import * as THREE from 'three';

/** Vertex animation ids understood by the shared toy shader. */
export const A = { NONE: 0, SWING: 1, LEG: 2, FLAP: 3, SPIN_Y: 4, JAW: 5, BOB: 6, SPIN_Z: 7, WAG: 8, SPIN_X: 9 } as const;

export interface PartOpts {
  p?: [number, number, number];
  r?: [number, number, number];
  s?: [number, number, number] | number;
  /** 0 = matte cloth, 1 = polished plastic */
  gloss?: number;
  /** emissive strength 0..n */
  emis?: number;
  anim?: number;
  phase?: number;
  pivot?: [number, number, number];
  /** darkens the lower end of the part, a cheap contact shadow */
  ao?: number;
  /** second colour towards the top */
  top?: number;
}

const cache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) { g = make(); cache.set(key, g); }
  return g;
}

function roundedBox(w: number, h: number, d: number, bev: number): THREE.BufferGeometry {
  // A chamfered box: 24 verts pushed in + bevel faces, flat shaded. Looks like moulded plastic.
  const x = w / 2, y = h / 2, z = d / 2, b = Math.min(bev, x * 0.9, y * 0.9, z * 0.9);
  const pos: number[] = [];
  const quad = (a: number[], b2: number[], c: number[], e: number[]) => { pos.push(...a, ...b2, ...c, ...a, ...c, ...e); };
  const tri = (a: number[], b2: number[], c: number[]) => { pos.push(...a, ...b2, ...c); };
  const X = x - b, Y = y - b, Z = z - b;
  quad([-X, -Y, z], [X, -Y, z], [X, Y, z], [-X, Y, z]);
  quad([X, -Y, -z], [-X, -Y, -z], [-X, Y, -z], [X, Y, -z]);
  quad([x, -Y, Z], [x, -Y, -Z], [x, Y, -Z], [x, Y, Z]);
  quad([-x, -Y, -Z], [-x, -Y, Z], [-x, Y, Z], [-x, Y, -Z]);
  quad([-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z]);
  quad([-X, -y, -Z], [X, -y, -Z], [X, -y, Z], [-X, -y, Z]);
  // vertical edges
  quad([X, -Y, z], [x, -Y, Z], [x, Y, Z], [X, Y, z]);
  quad([-x, -Y, Z], [-X, -Y, z], [-X, Y, z], [-x, Y, Z]);
  quad([x, -Y, -Z], [X, -Y, -z], [X, Y, -z], [x, Y, -Z]);
  quad([-X, -Y, -z], [-x, -Y, -Z], [-x, Y, -Z], [-X, Y, -z]);
  // top edges
  quad([-X, Y, z], [X, Y, z], [X, y, Z], [-X, y, Z]);
  quad([X, Y, -z], [-X, Y, -z], [-X, y, -Z], [X, y, -Z]);
  quad([x, Y, Z], [x, Y, -Z], [X, y, -Z], [X, y, Z]);
  quad([-x, Y, -Z], [-x, Y, Z], [-X, y, Z], [-X, y, -Z]);
  // bottom edges
  quad([X, -Y, z], [-X, -Y, z], [-X, -y, Z], [X, -y, Z]);
  quad([-X, -Y, -z], [X, -Y, -z], [X, -y, -Z], [-X, -y, -Z]);
  quad([x, -Y, -Z], [x, -Y, Z], [X, -y, Z], [X, -y, -Z]);
  quad([-x, -Y, Z], [-x, -Y, -Z], [-X, -y, -Z], [-X, -y, Z]);
  // corners
  tri([X, Y, z], [x, Y, Z], [X, y, Z]); tri([-x, Y, Z], [-X, Y, z], [-X, y, Z]);
  tri([x, Y, -Z], [X, Y, -z], [X, y, -Z]); tri([-X, Y, -z], [-x, Y, -Z], [-X, y, -Z]);
  tri([x, -Y, Z], [X, -Y, z], [X, -y, Z]); tri([-X, -Y, z], [-x, -Y, Z], [-X, -y, Z]);
  tri([X, -Y, -z], [x, -Y, -Z], [X, -y, -Z]); tri([-x, -Y, -Z], [-X, -Y, -z], [-X, -y, -Z]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3();
const _c = new THREE.Color(), _c2 = new THREE.Color();

/** Collects primitive parts into one vertex-coloured geometry, so a whole model is one draw call. */
export class Build {
  pos: number[] = []; nor: number[] = []; col: number[] = []; fx: number[] = []; piv: number[] = []; idx: number[] = [];
  private stack: THREE.Matrix4[] = [new THREE.Matrix4()];

  push(p: [number, number, number] = [0, 0, 0], r: [number, number, number] = [0, 0, 0], s: number | [number, number, number] = 1) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s));
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    return this;
  }
  pop() { this.stack.pop(); return this; }

  geo(g: THREE.BufferGeometry, color: number, o: PartOpts = {}) {
    const p = o.p ?? [0, 0, 0], r = o.r ?? [0, 0, 0], s = o.s ?? 1;
    _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e);
    if (typeof s === 'number') _s.setScalar(s); else _s.set(...s);
    _m.compose(_v.set(p[0], p[1], p[2]), _q, _s);
    const top = this.stack[this.stack.length - 1];
    _m.premultiply(top); _n.getNormalMatrix(_m);
    const pa = g.getAttribute('position'), na = g.getAttribute('normal');
    const base = this.pos.length / 3;
    const pv = _v.set(...(o.pivot ?? p)).applyMatrix4(top).toArray();
    _c.setHex(color); if (o.top !== undefined) _c2.setHex(o.top);
    g.computeBoundingBox(); const y0 = g.boundingBox!.min.y, yh = Math.max(1e-4, g.boundingBox!.max.y - y0);
    const ao = o.ao ?? 0.25;
    for (let i = 0; i < pa.count; i++) {
      const ly = (pa.getY(i) - y0) / yh;
      _v.fromBufferAttribute(pa, i).applyMatrix4(_m); this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(na, i).applyMatrix3(_n).normalize(); this.nor.push(_v.x, _v.y, _v.z);
      const k = 1 - ao * (1 - ly);
      let cr = _c.r, cg = _c.g, cb = _c.b;
      if (o.top !== undefined) { cr += (_c2.r - cr) * ly; cg += (_c2.g - cg) * ly; cb += (_c2.b - cb) * ly; }
      this.col.push(cr * k, cg * k, cb * k);
      this.fx.push(o.gloss ?? 0.35, o.emis ?? 0, o.anim ?? 0, o.phase ?? 0);
      this.piv.push(pv[0], pv[1], pv[2]);
    }
    const flip = _m.determinant() < 0;
    if (g.index) for (let i = 0; i < g.index.count; i += 3) {
      const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2);
      if (flip) this.idx.push(base + a, base + c, base + b); else this.idx.push(base + a, base + b, base + c);
    } else for (let i = 0; i < pa.count; i += 3) {
      if (flip) this.idx.push(base + i, base + i + 2, base + i + 1); else this.idx.push(base + i, base + i + 1, base + i + 2);
    }
    return this;
  }
  box(w: number, h: number, d: number, color: number, o: PartOpts & { bev?: number } = {}) {
    const b = o.bev ?? Math.min(w, h, d) * 0.16;
    return this.geo(cached(`b${w},${h},${d},${b}`, () => roundedBox(w, h, d, b)), color, o);
  }
  sph(r: number, color: number, o: PartOpts & { seg?: number } = {}) {
    const n = o.seg ?? 10;
    return this.geo(cached(`s${n}`, () => new THREE.SphereGeometry(1, n, Math.max(5, Math.round(n * 0.7)))), color, { ...o, s: mulS(o.s, r) });
  }
  /** half sphere, open below */
  dome(r: number, color: number, o: PartOpts & { seg?: number } = {}) {
    const n = o.seg ?? 12;
    return this.geo(cached(`d${n}`, () => new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.4)), 0, Math.PI * 2, 0, Math.PI / 2)), color, { ...o, s: mulS(o.s, r) });
  }
  cyl(rt: number, rb: number, h: number, color: number, o: PartOpts & { seg?: number; open?: boolean } = {}) {
    const n = o.seg ?? 10;
    return this.geo(cached(`c${rt},${rb},${h},${n},${o.open}`, () => new THREE.CylinderGeometry(rt, rb, h, n, 1, !!o.open)), color, o);
  }
  cone(r: number, h: number, color: number, o: PartOpts & { seg?: number } = {}) { return this.cyl(0.001, r, h, color, o); }
  cap(r: number, len: number, color: number, o: PartOpts & { seg?: number } = {}) {
    const n = o.seg ?? 8;
    return this.geo(cached(`k${r},${len},${n}`, () => new THREE.CapsuleGeometry(r, len, 3, n)), color, o);
  }
  tor(r: number, t: number, color: number, o: PartOpts & { seg?: number; arc?: number } = {}) {
    const n = o.seg ?? 14;
    return this.geo(cached(`t${r},${t},${n},${o.arc}`, () => new THREE.TorusGeometry(r, t, 6, n, o.arc ?? Math.PI * 2)), color, o);
  }
  lathe(pts: [number, number][], color: number, o: PartOpts & { seg?: number } = {}) {
    const n = o.seg ?? 14;
    return this.geo(cached(`l${n}${pts.join()}`, () => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n)), color, o);
  }
  /** flat shape in XY, extruded along Z */
  ext(pts: [number, number][], depth: number, color: number, o: PartOpts & { bev?: number } = {}) {
    return this.geo(cached(`e${depth}${o.bev}${pts.join()}`, () => {
      const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      const b = o.bev ?? 0;
      const g = new THREE.ExtrudeGeometry(sh, { depth: depth - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 6 });
      g.translate(0, 0, -(depth - b * 2) / 2);
      return g;
    }), color, o);
  }
  /** thin rod between two points */
  rod(a: [number, number, number], b: [number, number, number], r: number, color: number, o: PartOpts & { seg?: number; r2?: number } = {}) {
    const va = new THREE.Vector3(...a), vb = new THREE.Vector3(...b), d = vb.clone().sub(va), L = d.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const e = new THREE.Euler().setFromQuaternion(q), m = va.add(vb).multiplyScalar(0.5);
    return this.cyl(o.r2 ?? r, r, L, color, { ...o, seg: o.seg ?? 6, p: [m.x, m.y, m.z], r: [e.x, e.y, e.z], pivot: o.pivot ?? a });
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fx, 4));
    g.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.piv, 3));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
function mulS(s: PartOpts['s'], r: number): [number, number, number] {
  if (s === undefined) return [r, r, r];
  if (typeof s === 'number') return [s * r, s * r, s * r];
  return [s[0] * r, s[1] * r, s[2] * r];
}
