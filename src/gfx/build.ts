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
  /** what the part is made of, one of M; the builder's own material if left out */
  m?: number;
}

/** Second, simpler shape of a model while it is being built: round things get fewer sides, boxes lose their soft edge. */
let coarse = false;
const sides = (n: number, min = 5) => coarse ? Math.max(min, Math.round(n * 0.5)) : Math.round(n);
const cache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = cache.get(key);
  if (!g) { g = make(); cache.set(key, g); }
  return g;
}

/** Box with a soft edge: every face is a 4x4 grid whose rim bends over to the neighbour, so light catches the edges. */
function roundedBox(w: number, h: number, d: number, bev: number): THREE.BufferGeometry {
  const H = [w / 2, h / 2, d / 2], b = Math.min(bev, H[0] * 0.9, H[1] * 0.9, H[2] * 0.9), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
    const u = (ax + 1) % 3, v = (ax + 2) % 3, B = pos.length / 3;
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      const c = [0, 0, 0], n = [0, 0, 0]; n[ax] = s; if (i === 0 || i === 3) n[u] = i ? 1 : -1; if (j === 0 || j === 3) n[v] = j ? 1 : -1; const l = Math.hypot(...n);
      c[ax] = s * (H[ax] - b); c[u] = (i < 2 ? -1 : 1) * (H[u] - b); c[v] = (j < 2 ? -1 : 1) * (H[v] - b); for (let k = 0; k < 3; k++) { n[k] /= l; c[k] += n[k] * b; } pos.push(...c); nor.push(...n);
    }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const q = B + j * 4 + i; if (s > 0) idx.push(q, q + 1, q + 5, q, q + 5, q + 4); else idx.push(q, q + 5, q + 1, q, q + 4, q + 5); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** Turned part: soft where the profile bends gently, crisp where it has an edge. */
export function revolve(pts: [number, number][], n: number): THREE.BufferGeometry {
  const seg: [number, number][] = []; for (let i = 0; i < pts.length - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy) || 1; seg.push([dy / l, -dx / l]); }
  const pos: number[] = [], nor: number[] = [], idx: number[] = []; const at = (i: number, s: number): [number, number] => { const a = seg[s], b = seg[i === s ? s - 1 : s + 1]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.55) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  for (let s = 0; s < seg.length; s++) { const B = pos.length / 3; for (const i of [s, s + 1]) { const N = at(i, s); for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, c = Math.sin(a), z = Math.cos(a); pos.push(pts[i][0] * c, pts[i][1], pts[i][0] * z); nor.push(N[0] * c, N[1], N[0] * z); } } for (let k = 0; k < n; k++) { const q = B + k, t = q + n + 1; if (pts[s][0] > 1e-4) idx.push(q, q + 1, t + 1); if (pts[s + 1][0] > 1e-4) idx.push(q, t + 1, t); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** Sheet of nu x nv cells bent by f(u, v); both sides get their own faces. */
export function sheet(nu: number, nv: number, f: (u: number, v: number) => [number, number, number], thick = 0.012): THREE.BufferGeometry {
  if (coarse) { nu = nu > 2 ? Math.ceil(nu / 2) : nu; nv = nv > 2 ? Math.ceil(nv / 2) : nv; } const P = (u: number, v: number) => new THREE.Vector3(...f(u, v)), pos: number[] = [], nor: number[] = [], idx: number[] = [], e = 0.01;
  for (const s of [1, -1]) { const B = pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = P(u, v), n = P(Math.min(1, u + e), v).sub(P(Math.max(0, u - e), v)).cross(P(u, Math.min(1, v + e)).sub(P(u, Math.max(0, v - e)))); if (n.lengthSq() < 1e-14) n.set(0, -1, 0); n.normalize().multiplyScalar(-s); pos.push(p.x + n.x * thick / 2, p.y + n.y * thick / 2, p.z + n.z * thick / 2); nor.push(n.x, n.y, n.z); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = B + j * (nu + 1) + i, t = q + nu + 1; if (s < 0) idx.push(q, q + 1, t + 1, q, t + 1, t); else idx.push(q, t + 1, q + 1, q, t, t + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
/** A stone: a ball, knocked flat from many sides, then worn. */
export function chisel(seed: number, cuts: number, flat = 0.75, worn = 0.05, detail = 4): THREE.BufferGeometry {
  if (coarse) detail >>= 1; const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute('position') as THREE.BufferAttribute, R = rnd(seed), pl: [THREE.Vector3, number][] = [], v = new THREE.Vector3(), n = new THREE.Vector3(), sum = new Map<string, THREE.Vector3>(), keys: string[] = [];
  for (let i = 0; i < cuts; i++) { const y = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - y * y); pl.push([new THREE.Vector3(Math.cos(a) * s, y, Math.sin(a) * s), 0.58 + R() * 0.3]); }
  const f = [R() * 9, R() * 9, R() * 9];
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); keys.push(`${Math.round(v.x * 500)},${Math.round(v.y * 500)},${Math.round(v.z * 500)}`); let r = 1.02; for (const [q, d] of pl) { const k = v.dot(q); if (k > 0.05) r = Math.min(r, d / k); } r += worn * (Math.sin(v.x * 7 + f[0]) * Math.sin(v.y * 8 + f[1]) + Math.sin(v.z * 13 + f[2]) * 0.5); p.setXYZ(i, v.x * r, v.y * r * flat, v.z * r); }
  g.computeVertexNormals(); const na = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(na, i); const o = sum.get(keys[i]); if (o) o.add(n); else sum.set(keys[i], n.clone()); }
  for (let i = 0; i < p.count; i++) { v.copy(sum.get(keys[i])!).normalize(); n.fromBufferAttribute(na, i).lerp(v, 0.6).normalize(); na.setXYZ(i, n.x, n.y, n.z); } return g;
}
export function rnd(seed: number) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** What things are made of. Every part of a model names one; the pictures are layers of one texture. */
export const M = { PLASTIC: 0, METAL: 1, STONE: 2, WOOD: 3, CLOTH: 4, LEAF: 5, WAX: 6, ICE: 7, CHITIN: 8, SAND: 9, KNIT: 10, PAPER: 11, LACQUER: 12, FUR: 13 } as const;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _n = new THREE.Matrix3();
const _c = new THREE.Color(), _c2 = new THREE.Color();

/** Collects primitive parts into one vertex-coloured geometry, so a whole model is one draw call. */
export class Build {
  /** `fine`: how round round things are. `mat`: what most of the model is made of. Shiny grey, brass and gold parts are metal unless told otherwise. */
  constructor(public mat: number = M.PLASTIC, public fine = 1.4) {}
  /** [first index, index count, size] of every part, so that small parts can be left out of shadows */
  private parts: [number, number, number][] = [];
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
    const ao = o.ao ?? 0.25, mt = o.m ?? ((o.gloss ?? 0) >= 0.99 && metallic(_c) && !(o.emis! > 0.4) ? M.METAL : this.mat);
    for (let i = 0; i < pa.count; i++) {
      const ly = (pa.getY(i) - y0) / yh;
      _v.fromBufferAttribute(pa, i).applyMatrix4(_m); this.pos.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(na, i).applyMatrix3(_n).normalize(); this.nor.push(_v.x, _v.y, _v.z);
      const k = 1 - ao * (1 - ly);
      let cr = _c.r, cg = _c.g, cb = _c.b;
      if (o.top !== undefined) { cr += (_c2.r - cr) * ly; cg += (_c2.g - cg) * ly; cb += (_c2.b - cb) * ly; }
      this.col.push(cr * k, cg * k, cb * k);
      this.fx.push(o.gloss ?? 0.35, o.emis ?? 0, o.anim ?? 0, o.phase ?? 0);
      this.piv.push(pv[0], pv[1], pv[2], mt);
    }
    const flip = _m.determinant() < 0, from = this.idx.length; g.computeBoundingSphere(); const size = g.boundingSphere!.radius * _m.getMaxScaleOnAxis();
    if (g.index) for (let i = 0; i < g.index.count; i += 3) {
      const a = g.index.getX(i), b = g.index.getX(i + 1), c = g.index.getX(i + 2);
      if (flip) this.idx.push(base + a, base + c, base + b); else this.idx.push(base + a, base + b, base + c);
    } else for (let i = 0; i < pa.count; i += 3) {
      if (flip) this.idx.push(base + i, base + i + 2, base + i + 1); else this.idx.push(base + i, base + i + 1, base + i + 2);
    }
    this.parts.push([from, this.idx.length - from, size]);
    return this;
  }
  box(w: number, h: number, d: number, color: number, o: PartOpts & { bev?: number } = {}) {
    const b = o.bev ?? Math.min(w, h, d) * 0.16;
    if (coarse || Math.max(w, h, d) < 0.24 || Math.min(w, h, d) < 0.045) return this.geo(cached(`q${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)), color, o);
    return this.geo(cached(`b${w},${h},${d},${b}`, () => roundedBox(w, h, d, b)), color, o);
  }
  sph(r: number, color: number, o: PartOpts & { seg?: number } = {}) {
    const n = Math.max(4, sides((o.seg ?? 10) * (r < 0.09 ? 0.8 : this.fine)));
    return this.geo(cached(`s${n}`, () => new THREE.SphereGeometry(1, n, Math.max(5, Math.round(n * 0.7)))), color, { ...o, s: mulS(o.s, r) });
  }
  /** half sphere, open below */
  dome(r: number, color: number, o: PartOpts & { seg?: number } = {}) {
    const n = sides((o.seg ?? 12) * this.fine);
    return this.geo(cached(`d${n}`, () => new THREE.SphereGeometry(1, n, Math.max(4, Math.round(n * 0.4)), 0, Math.PI * 2, 0, Math.PI / 2)), color, { ...o, s: mulS(o.s, r) });
  }
  cyl(rt: number, rb: number, h: number, color: number, o: PartOpts & { seg?: number; open?: boolean } = {}) {
    const s = o.seg ?? 10, n = s < 7 ? s : sides(s * this.fine), m = Math.max(rt, rb), y = h / 2;
    // thin rods stay plain, everything else gets a softened rim
    return this.geo(cached(`c${rt},${rb},${h},${n},${o.open},${coarse}`, () => {
      if (coarse || o.open || m < 0.13 || s < 7) return new THREE.CylinderGeometry(rt, rb, h, n, 1, !!o.open);
      const e = Math.min(0.06, m * 0.12, h * 0.3), t: [number, number][] = rt > e * 2 ? [[rt, y - e], [rt - e * 0.3, y - e * 0.3], [rt - e, y], [0, y]] : [[rt, y]], q: [number, number][] = rb > e * 2 ? [[0, -y], [rb - e, -y], [rb - e * 0.3, -y + e * 0.3], [rb, -y + e]] : [[rb, -y]]; return revolve([...q, ...t], n);
    }), color, o);
  }
  cone(r: number, h: number, color: number, o: PartOpts & { seg?: number } = {}) { return this.cyl(0.001, r, h, color, o); }
  cap(r: number, len: number, color: number, o: PartOpts & { seg?: number } = {}) {
    const n = sides((o.seg ?? 8) * this.fine);
    return this.geo(cached(`k${r},${len},${n}`, () => new THREE.CapsuleGeometry(r, len, coarse ? 2 : this.fine > 1.2 ? 4 : 3, n)), color, o);
  }
  tor(r: number, t: number, color: number, o: PartOpts & { seg?: number; arc?: number } = {}) {
    const n = sides((o.seg ?? 14) * this.fine, 8);
    return this.geo(cached(`t${r},${t},${n},${o.arc}`, () => new THREE.TorusGeometry(r, t, coarse ? 4 : t < 0.05 ? 5 : 8, n, o.arc ?? Math.PI * 2)), color, o);
  }
  lathe(pts: [number, number][], color: number, o: PartOpts & { seg?: number } = {}) {
    const n = sides((o.seg ?? 14) * this.fine);
    return this.geo(cached(`l${n}${pts.join()}`, () => revolve(pts, n)), color, o);
  }
  /** flat shape in XY, extruded along Z */
  ext(pts: [number, number][], depth: number, color: number, o: PartOpts & { bev?: number } = {}) {
    return this.geo(cached(`e${depth}${o.bev}${coarse}${pts.join()}`, () => {
      const sh = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
      const b = o.bev ?? 0;
      const g = new THREE.ExtrudeGeometry(sh, { depth: depth - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: coarse ? 1 : 2, curveSegments: 8 });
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
    g.setAttribute('aPivot', new THREE.Float32BufferAttribute(this.piv, 4));
    // big parts first: the shadow pass stops after them (see castBig)
    const sorted: number[] = [], small = this.parts.filter(p => p[2] < 0.15), big = this.parts.filter(p => p[2] >= 0.15); for (const [a, n] of big) for (let i = 0; i < n; i++) sorted.push(this.idx[a + i]); g.userData.big = sorted.length; for (const [a, n] of small) for (let i = 0; i < n; i++) sorted.push(this.idx[a + i]);
    g.setIndex(sorted);
    g.computeBoundingSphere();
    return g;
  }
}
/** grey or brass coloured */
function metallic(c: THREE.Color) { const a = Math.max(c.r, c.g, c.b), b = Math.min(c.r, c.g, c.b); return a > 0.08 && ((a - b) / a < 0.22 || (c.r >= c.g && c.g > c.b * 1.6 && c.g > c.r * 0.45)); }
/** `low`: draw the simple shapes, for the lowest quality level. `mid`: only for things that come in crowds, for phones. */
export const lod = { low: false, mid: false };
const twin = new Map<() => THREE.BufferGeometry, THREE.BufferGeometry>();
/** Builds a model twice, fine and simple, into one geometry. Shadows and the lowest quality level use the simple one. */
export function withLod(make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const old = twin.get(make); if (old) return old; const a = make(); coarse = true; let b: THREE.BufferGeometry; try { b = make(); } finally { coarse = false; }
  const g = new THREE.BufferGeometry(), na = a.getAttribute('position').count;
  for (const k of Object.keys(a.attributes)) { const p = a.getAttribute(k) as THREE.BufferAttribute, q = b.getAttribute(k) as THREE.BufferAttribute, d = new Float32Array(p.array.length + q.array.length); d.set(p.array); d.set(q.array, p.array.length); g.setAttribute(k, new THREE.BufferAttribute(d, p.itemSize)); }
  const ia = a.index!.array, ib = b.index!.array, ix: number[] = []; for (let i = 0; i < ia.length; i++) ix.push(ia[i]); for (let i = 0; i < ib.length; i++) ix.push(ib[i] + na); g.setIndex(ix);
  g.boundingSphere = a.boundingSphere!.clone(); g.boundingBox = a.boundingBox?.clone() ?? null; g.userData = { hi: ia.length, lo: ib.length, big: b.userData.big }; g.setDrawRange(0, ia.length); twin.set(make, g); a.dispose(); b.dispose(); return g;
}
/** Picks the right half of a `withLod` geometry for every pass; other geometries only leave their small parts out of the shadow. */
export function castBig(m: THREE.Object3D, crowd = false) {
  const main = (g: THREE.BufferGeometry) => { const u = g.userData; if (u.hi) { if (lod.low || crowd && lod.mid) g.setDrawRange(u.hi, u.lo); else g.setDrawRange(0, u.hi); } else g.setDrawRange(0, Infinity); };
  m.onBeforeRender = (_r, _s, _c, g) => main(g);
  m.onBeforeShadow = (_r, _o, _c, _s, g) => { const u = g.userData; if (u.big) g.setDrawRange(u.hi ?? 0, u.big); }; m.onAfterShadow = (_r, _o, _c, _s, g) => main(g); return m;
}
function mulS(s: PartOpts['s'], r: number): [number, number, number] {
  if (s === undefined) return [r, r, r];
  if (typeof s === 'number') return [s * r, s * r, s * r];
  return [s[0] * r, s[1] * r, s[2] * r];
}
