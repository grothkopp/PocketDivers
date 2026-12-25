import * as THREE from 'three';
import { shared, toyMaterial, Batch } from '../gfx/material';
import { Build, M, chisel } from '../gfx/build';
import { spriteAtlas } from '../gfx/tiles';
import type { World } from '../game/world';

export const S = { DOT: 0, SMOKE: 1, SPARK: 2, STAR: 3, RING: 4, SPLAT: 5, LEAF: 6, FLAME: 7, SMOKE2: 8, CRATER: 9, FIRE: 10 } as const;

class Sprites {
  mesh: THREE.Mesh; n = 0; private i = 0;
  pos: Float32Array; col: Float32Array; ex: Float32Array; ax: THREE.InstancedBufferAttribute[]; geo: THREE.InstancedBufferGeometry;
  constructor(public max: number, add: boolean, tex: THREE.Texture, order: number) {
    const g = this.geo = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1); g.setAttribute('position', q.getAttribute('position')); g.setAttribute('uv', q.getAttribute('uv')); g.setIndex(q.index);
    this.pos = new Float32Array(max * 4); this.col = new Float32Array(max * 4); this.ex = new Float32Array(max * 4);
    this.ax = [this.pos, this.col, this.ex].map(a => { const b = new THREE.InstancedBufferAttribute(a, 4); b.setUsage(THREE.DynamicDrawUsage); return b; });
    g.setAttribute('iP', this.ax[0]); g.setAttribute('iC', this.ax[1]); g.setAttribute('iE', this.ax[2]);
    // smoke is lit by the sun like a solid thing, fire is hottest where the picture is thickest
    const m = new THREE.ShaderMaterial({ uniforms: { t: { value: tex }, uSun: shared.uSunDir, uAir: shared.uAir }, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: `attribute vec4 iP, iC, iE; uniform vec3 uSun; varying vec2 vU; varying vec4 vC; varying vec4 vL; void main(){ float k = iE.x; vU = (uv + vec2(mod(k,4.0), 3.0-floor(k/4.0))) / 4.0; vC = iC;
        vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); vec2 p = position.xy * iP.w; p.x *= iE.z; float c=cos(iE.y), s=sin(iE.y); vec3 l = mat3(viewMatrix) * uSun; vL = vec4(l.x*c+l.y*s, l.y*c-l.x*s, l.z, (k == 1.0 || k == 8.0 || k == 10.0 || k == 7.0 || k == 5.0) ? 1.0 : 0.0); mv.xy += vec2(p.x*c-p.y*s, p.x*s+p.y*c); mv.z += iE.w; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D t; uniform vec3 uAir; varying vec2 vU; varying vec4 vC; varying vec4 vL; void main(){ vec4 q = texture2D(t, vU); float a = q.r * vC.a; if(a<0.004) discard; vec3 c = vC.rgb;
        ${add ? 'c *= mix(1.0, 0.12 + 1.75*q.g*q.g, vL.w);' : 'vec2 n = q.ba*2.0-1.0; float d = dot(vec3(n, sqrt(max(0.0,1.0-dot(n,n)))), vL.xyz); c *= mix(vec3(1.0), uAir*(0.50+0.85*max(0.0,d*0.6+0.4)), vL.w);'} gl_FragColor = vec4(c, a); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  begin() { this.i = 0; }
  put(x: number, y: number, z: number, size: number, r: number, g: number, b: number, a: number, kind: number, rot: number, stretch: number, bias: number) {
    if (this.i >= this.max) return; const k = this.i++ * 4;
    this.pos[k] = x; this.pos[k + 1] = y; this.pos[k + 2] = z; this.pos[k + 3] = size; this.col[k] = r; this.col[k + 1] = g; this.col[k + 2] = b; this.col[k + 3] = a; this.ex[k] = kind; this.ex[k + 1] = rot; this.ex[k + 2] = stretch; this.ex[k + 3] = bias;
  }
  end() { this.geo.instanceCount = this.i; this.mesh.visible = this.i > 0; for (const a of this.ax) { a.clearUpdateRanges(); a.addUpdateRange(0, this.i * 4); a.needsUpdate = true; } }
}

export interface PO { v?: [number, number, number]; life?: number; s0?: number; s1?: number; c?: number; c1?: number; a?: number; add?: boolean; k?: number; g?: number; drag?: number; rot?: number; spin?: number; glow?: number; align?: boolean; stretch?: number; delay?: number }
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; r: number; gr: number; b: number; r1: number; g1: number; b1: number; a: number; add: boolean; k: number; g: number; drag: number; rot: number; spin: number; align: boolean; st: number; delay: number }
interface Chunk { x: number; y: number; z: number; vx: number; vy: number; vz: number; rx: number; ry: number; rz: number; sp: number; s: THREE.Vector3; t: number; col: THREE.Color; kind: number }

const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const CASING = new THREE.Color(0xe8b040);
const rr = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  group = new THREE.Group(); ps: P[] = []; private pool: P[] = []; private A: Sprites; private N: Sprites;
  chunks: Chunk[] = []; private cm: THREE.InstancedMesh; decals: THREE.InstancedMesh; private di = 0; private dn = 0; private dex: THREE.InstancedBufferAttribute;
  private marks: THREE.InstancedMesh; private mi = 0; private mex: THREE.InstancedBufferAttribute; beams: Batch; density = 1; shake = 0;
  private lights: { l: THREE.PointLight; t: number; life: number; i: number }[]; private li = 0;
  private sc: { x: number; z: number; t: number }[] = [];
  world!: World;
  constructor(gl: THREE.WebGLRenderer, public scene: THREE.Scene, points: THREE.PointLight[]) {
    const t = spriteAtlas(gl); this.A = new Sprites(900, true, t, 12); this.N = new Sprites(900, false, t, 11); this.group.add(this.A.mesh, this.N.mesh);
    const { mat } = toyMaterial(false); const bg = new Build(M.STONE).geo(chisel(5, 7, 0.9, 0.02, 1), 0xffffff, { s: 0.62, ao: 0, gloss: 0.3 }).done(); this.cm = new THREE.InstancedMesh(bg, mat, 220); this.cm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(660), 3); this.cm.castShadow = true; this.cm.frustumCulled = false; this.group.add(this.cm);
    // decals
    const dg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.dex = new THREE.InstancedBufferAttribute(new Float32Array(240 * 4), 4); dg.setAttribute('iE', this.dex);
    const dm = new THREE.ShaderMaterial({ uniforms: { t: { value: t }, uSun: shared.uSunDir, uAir: shared.uAir }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: `attribute vec4 iE; varying vec2 vU; varying vec4 vC; varying vec3 vX, vZ, vV; varying float vK; void main(){ float k = floor(iE.w); vK = k; vU=(uv+vec2(mod(k,4.0),3.0-floor(k/4.0)))/4.0; vC=vec4(iE.rgb, fract(iE.w)); vX = normalize(instanceMatrix[0].xyz); vZ = -normalize(instanceMatrix[2].xyz); vec4 w = instanceMatrix*vec4(position,1.0); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
      // blood, oil and paint are wet: they have a rim and catch the sun
      fragmentShader: `uniform sampler2D t; uniform vec3 uSun, uAir; varying vec2 vU; varying vec4 vC; varying vec3 vX, vZ, vV; varying float vK; void main(){ vec4 q = texture2D(t,vU); float a=q.r*vC.a; if(a<0.01) discard; vec2 g = q.ba*2.0-1.0; vec3 n = normalize(cross(vZ,vX) + (vX*g.x+vZ*g.y)*1.3); float wet = step(4.5,vK)*step(vK,5.5); float d = max(0.0,dot(n,uSun)); vec3 c = vC.rgb*(0.55+0.75*d)*mix(1.0,0.65+0.6*q.g,wet); vec3 h = normalize(uSun+normalize(vV)); c += uAir*wet*(pow(max(0.0,dot(n,h)),60.0)*0.9 + 0.05*pow(1.0-max(0.0,dot(n,normalize(vV))),3.0)); if(vK > 8.5) { c = mix(c*1.1, c*2.8, q.g) + uAir*vec3(0.075,0.060,0.045)*smoothstep(0.35,0.9,q.g)*(0.4+d); a *= 0.55 + 0.45*smoothstep(0.75,0.35,q.g); } gl_FragColor=vec4(c,mix(a,min(1.0,a*1.25),wet)); }` });
    this.decals = new THREE.InstancedMesh(dg, dm, 240); this.decals.count = 0; this.decals.frustumCulled = false; this.decals.renderOrder = 2; this.group.add(this.decals);
    // ground markers (telegraphs, zones), rewritten every frame
    const mg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.mex = new THREE.InstancedBufferAttribute(new Float32Array(48 * 4), 4); mg.setAttribute('iE', this.mex);
    const mm = new THREE.ShaderMaterial({ uniforms: { uTime: shared.uTime }, transparent: true, depthWrite: false, vertexShader: `attribute vec4 iE; varying vec2 vU; varying vec4 vC; void main(){ vU=uv*2.0-1.0; vC=iE; vec4 v=viewMatrix*instanceMatrix*vec4(position,1.0); gl_Position=projectionMatrix*v; /* drawn a little in front of the ground, but behind whatever stands on it */ v.z+=0.35+length(instanceMatrix[0].xyz)*0.33; vec4 n=projectionMatrix*v; gl_Position.z=n.z/n.w*gl_Position.w; }`, fragmentShader: `uniform float uTime; varying vec2 vU; varying vec4 vC; void main(){ float d=length(vU); if(d>1.0) discard; float fill=vC.a; float edge=smoothstep(0.89,0.92,d)*smoothstep(0.985,0.96,d); float dark=smoothstep(0.83,0.89,d)*smoothstep(1.0,0.97,d)*0.42; float a=atan(vU.y,vU.x); float dash=step(0.35,fract(a*2.5465+uTime*0.6)); float inner=step(d,fill)*0.13; float ring=smoothstep(0.035,0.0,abs(d-fill))*step(0.02,fill)*0.6; float hot=clamp(edge*dash*0.95+ring+inner+0.025,0.0,1.0); float al=max(hot,dark); gl_FragColor=vec4(vC.rgb*mix(0.12,1.0,hot/al), al); }` });
    this.marks = new THREE.InstancedMesh(mg, mm, 48); this.marks.frustumCulled = false; this.marks.renderOrder = 3; this.group.add(this.marks);
    const beamG = new Build().cyl(1, 1, 1, 0xffffff, { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], seg: 6, emis: 1, ao: 0 }).done(); this.beams = new Batch(beamG, 40, { cast: false, receive: false });
    const bm = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); (this.beams.mesh as any).material = bm; this.beams.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(120), 3); this.beams.mesh.renderOrder = 10; this.group.add(this.beams.mesh);
    this.lights = points.map(l => ({ l, t: 0, life: 1, i: 0 }));
    scene.add(this.group);
  }
  reset(w: World) { this.world = w; this.ps.length = 0; this.chunks.length = 0; this.sc.length = 0; this.di = this.dn = 0; this.decals.count = 0; this.shake = 0; for (const l of this.lights) { l.t = 0; l.l.intensity = 0; } }

  p(x: number, y: number, z: number, o: PO) {
    if (this.ps.length > 1500) return; const q = this.pool.pop() ?? ({} as P), v = o.v; q.x = x; q.y = y; q.z = z; q.vx = v ? v[0] : 0; q.vy = v ? v[1] : 0; q.vz = v ? v[2] : 0; q.t = 0; q.life = o.life ?? 0.6; q.s0 = o.s0 ?? 0.4; q.s1 = o.s1 ?? q.s0;
    const gl = o.glow ?? 1; _c.setHex(o.c ?? 0xffffff); q.r = _c.r * gl; q.gr = _c.g * gl; q.b = _c.b * gl; if (o.c1 !== undefined) { _c.setHex(o.c1); q.r1 = _c.r * gl; q.g1 = _c.g * gl; q.b1 = _c.b * gl; } else { q.r1 = q.r; q.g1 = q.gr; q.b1 = q.b; }
    q.a = o.a ?? 1; q.add = !!o.add; q.k = o.k ?? 0; q.g = o.g ?? 0; q.drag = o.drag ?? 0; q.rot = o.rot ?? Math.random() * 6.28; q.spin = o.spin ?? 0; q.align = !!o.align; q.st = o.stretch ?? 1; q.delay = o.delay ?? 0; this.ps.push(q);
  }
  light(x: number, y: number, z: number, col: number, i: number, life: number, dist = 14) { const l = this.lights[this.li = (this.li + 1) % this.lights.length]; l.l.position.set(x, y, z); l.l.color.setHex(col); l.l.distance = dist; l.i = i; l.t = l.life = life; }
  decal(x: number, z: number, size: number, col: number, a: number, k: number = S.SPLAT) {
    if ((col >> 16) < 0x16 && k !== S.CRATER) { k = S.CRATER; size *= 1.25; a = Math.min(0.88, a * 1.2); } // soot, not paint
    const i = this.di; this.di = (this.di + 1) % 240; this.dn = Math.min(240, this.dn + 1); const w = this.world, h = 0.8, nx = w.y(x - h, z) - w.y(x + h, z), nz = w.y(x, z - h) - w.y(x, z + h); _p.set(nx, 2 * h, nz).normalize(); _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _p); _q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28));
    _m.compose(_p.set(x, w.y(x, z) + 0.04, z), _q, _s.set(size, 1, size)); this.decals.setMatrixAt(i, _m); _c.setHex(col); this.dex.setXYZW(i, _c.r, _c.g, _c.b, k + Math.min(0.99, a)); this.decals.count = this.dn; this.decals.instanceMatrix.needsUpdate = true; this.dex.needsUpdate = true;
  }
  mark(x: number, z: number, r: number, col: number, fill = 0, k = 1) { if (this.mi >= 48) return; _m.makeScale(r, 1, r).setPosition(x, this.world.y(x, z) + 0.12, z); this.marks.setMatrixAt(this.mi, _m); _c.setHex(col); this.mex.setXYZW(this.mi++, _c.r * k, _c.g * k, _c.b * k, fill); }
  beam(x: number, y: number, z: number, x1: number, y1: number, z1: number, w: number, col: number, k = 1) { if (this.beams.n >= 40) return; _p.set(x1 - x, y1 - y, z1 - z); const L = _p.length(); _q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), _p.normalize()); _m.compose(_p.set(x, y, z), _q, _s.set(w, w, L)); _c.setHex(col).multiplyScalar(k); this.beams.mesh.setColorAt(this.beams.n, _c); this.beams.mesh.instanceColor!.needsUpdate = true; this.beams.add(_m); }
  chunk(x: number, y: number, z: number, n: number, col: number, size: number, pow: number, up = 1) { for (let i = 0; i < n; i++) { if (this.chunks.length >= 220) this.chunks.shift(); const a = Math.random() * 6.28, v = rr(0.3, 1) * pow; this.chunks.push({ x, y: y + rr(0, 0.5), z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rr(0.5, 1.2) * pow * up, rx: rr(0, 6), ry: rr(0, 6), rz: rr(0, 6), sp: rr(4, 14), s: new THREE.Vector3(rr(0.5, 1.3), rr(0.3, 0.9), rr(0.5, 1.3)).multiplyScalar(size), t: rr(2.5, 5), col: new THREE.Color(col).multiplyScalar(rr(0.75, 1.15)), kind: 0 }); } }

  // ---- compound effects
  splat(x: number, y: number, z: number, col: number, n: number, dx = 0, dz = 0) { for (let i = 0; i < n; i++) this.p(x, y, z, { v: [dx * rr(1, 5) + rr(-2.5, 2.5), rr(1, 5), dz * rr(1, 5) + rr(-2.5, 2.5)], life: rr(0.3, 0.6), s0: rr(0.15, 0.4), s1: 0.05, c: col, g: 14, k: S.SPLAT, a: 0.95 }); }
  sparks(x: number, y: number, z: number, n: number, col = 0xffc060, pow = 7) { for (let i = 0; i < n; i++) this.p(x, y, z, { v: [rr(-1, 1) * pow, rr(0.1, 1) * pow, rr(-1, 1) * pow], life: rr(0.15, 0.45), s0: rr(0.25, 0.5), s1: 0.05, c: col, glow: 4, add: true, g: 16, k: S.SPARK, align: true, stretch: 1.6 }); }
  muzzle(x: number, y: number, z: number, a: number, col: number, s = 1) { this.p(x, y, z, { life: 0.05, s0: 0.9 * s, s1: 1.3 * s, c: col, glow: 5, add: true, k: S.STAR }); this.p(x + Math.sin(a) * 0.4, y, z + Math.cos(a) * 0.4, { life: 0.06, s0: 0.6 * s, s1: 0.8 * s, c: 0xffffff, glow: 4, add: true }); if (Math.random() < 0.4) this.p(x, y, z, { v: [Math.sin(a) * 2, 0.8, Math.cos(a) * 2], life: 0.5, s0: 0.2, s1: 0.8, c: 0xcccccc, a: 0.25, k: S.SMOKE, drag: 3 }); this.light(x, y + 0.3, z, col, 14 * s, 0.07, 8); if (this.density > 0.5 && this.chunks.length < 150) this.chunks.push({ x: x - Math.sin(a) * 0.6, y, z: z - Math.cos(a) * 0.6, vx: Math.cos(a) * rr(1.5, 3) + rr(-0.4, 0.4), vz: -Math.sin(a) * rr(1.5, 3) + rr(-0.4, 0.4), vy: rr(2, 3.6), rx: 0, ry: a, rz: 0, sp: rr(9, 20), s: new THREE.Vector3(0.035, 0.035, 0.1), t: rr(1.2, 2.4), col: CASING, kind: 1 }); }
  dust(x: number, z: number, n: number, pow = 1.5, s = 0.8) { const y = this.world.y(x, z) + 0.15, c = this.world.b.dust; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; this.p(x, y, z, { v: [Math.cos(a) * pow * rr(0.3, 1), rr(0.2, 0.9), Math.sin(a) * pow * rr(0.3, 1)], life: rr(0.4, 0.9), s0: s * 0.4, s1: s * 1.4, c, a: 0.38, k: S.SMOKE, drag: 3 }); } }
  explosion(x: number, y: number, z: number, r: number, o: { col?: number; smoke?: number; chunks?: number; scorch?: boolean } = {}) {
    const k = r / 3, d = this.density, col = o.col ?? 0xffa040;
    this.p(x, y + 0.4 * k, z, { life: 0.1, s0: Math.min(r * 1.1, 4.4), s1: Math.min(r * 1.6, 6), c: 0xffe2a0, glow: 3.2, add: true });
    this.p(x, y + 0.2, z, { life: 0.35, s0: r * 0.8, s1: r * 3.0, c: 0xffe0b0, glow: 1.2, a: 0.7, add: true, k: S.RING });
    for (let i = 0; i < 9 * d + 5 * k; i++) { const a = Math.random() * 6.28, v = rr(1, 7) * k; this.p(x, y + 0.3, z, { v: [Math.cos(a) * v, rr(1, 6) * k, Math.sin(a) * v], life: rr(0.25, 0.55), s0: rr(0.8, 1.5) * k, s1: rr(1.4, 2.4) * k, c: 0xffe49a, c1: 0xff3a08, glow: 4.6, add: true, k: S.FIRE, drag: 5, spin: rr(-2, 2) }); }
    for (let i = 0; i < 9 * d + 5 * k; i++) { const a = Math.random() * 6.28, v = rr(0.5, 5) * k; this.p(x, y + 0.4, z, { v: [Math.cos(a) * v, rr(1, 5) * k, Math.sin(a) * v], life: rr(0.9, 1.9), s0: rr(0.7, 1.3) * k, s1: rr(2, 3.6) * k, c: 0x3a332e, c1: o.smoke ?? 0x8a8078, a: 0.72, k: i & 1 ? S.SMOKE : S.SMOKE2, drag: 3.2, spin: rr(-1, 1), delay: 0.06 }); }
    this.sparks(x, y + 0.4, z, Math.round(10 * d * k + 4), col, 9 * Math.sqrt(k)); this.light(x, y + 1.6, z, col, 160 * k, 0.4, 9 + r * 4);
    this.chunk(x, y + 0.2, z, Math.round((o.chunks ?? 7) * d * Math.min(2, k + 0.3)), this.world.b.ground[2], 0.22 * Math.sqrt(k), 6.5 * Math.sqrt(k), 1.3);
    if (o.scorch !== false && y < this.world.y(x, z) + 1.2) { if (!this.sc.some(q => Math.hypot(q.x - x, q.z - z) < r * 0.55 && q.t > shared.uTime.value - 25)) { this.decal(x, z, r * 2.9, 0x14100c, 0.8, S.CRATER); this.sc.push({ x, z, t: shared.uTime.value }); if (this.sc.length > 40) this.sc.shift(); } this.world.scorch(x, z, r * 0.95); }
  }
  fire(x: number, y: number, z: number, s = 1) { this.p(x + rr(-0.3, 0.3) * s, y, z + rr(-0.3, 0.3) * s, { v: [rr(-0.4, 0.4), rr(1.4, 3), rr(-0.4, 0.4)], life: rr(0.3, 0.65), s0: rr(0.6, 1.1) * s, s1: 0.15 * s, c: 0xffd060, c1: 0xff3000, glow: 2.6, add: true, k: S.FLAME, rot: rr(-0.4, 0.4) }); if (Math.random() < 0.15) this.p(x, y + 1, z, { v: [0.3, 2, 0], life: 1.2, s0: 0.5 * s, s1: 1.6 * s, c: 0x2a2522, a: 0.35, k: S.SMOKE }); }

  update(dt: number, cam: THREE.Camera) {
    const { A, N, ps } = this; A.begin(); N.begin(); const vm = cam.matrixWorldInverse.elements;
    for (let i = ps.length - 1; i >= 0; i--) {
      const q = ps[i]; if (q.delay > 0) { q.delay -= dt; continue; } q.t += dt; if (q.t >= q.life) { this.pool.push(q); ps[i] = ps[ps.length - 1]; ps.pop(); continue; }
      q.vy -= q.g * dt; if (q.drag) { const f = Math.exp(-q.drag * dt); q.vx *= f; q.vy *= f; q.vz *= f; } q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.rot += q.spin * dt;
      const t = q.t / q.life, e = 1 - (1 - t) * (1 - t), s = q.s0 + (q.s1 - q.s0) * e, a = q.a * (t < 0.1 && !q.add ? t * 10 : 1) * (1 - t * t); let rot = q.rot;
      if (q.align) { const vx = vm[0] * q.vx + vm[4] * q.vy + vm[8] * q.vz, vy = vm[1] * q.vx + vm[5] * q.vy + vm[9] * q.vz; rot = Math.atan2(vy, vx); }
      (q.add ? A : N).put(q.x, q.y, q.z, s, q.r + (q.r1 - q.r) * t, q.gr + (q.g1 - q.gr) * t, q.b + (q.b1 - q.b) * t, a, q.k, rot, q.st, q.add ? 0.3 : 0.15);
    }
    A.end(); N.end();
    let n = 0; for (let i = this.chunks.length - 1; i >= 0; i--) { const c = this.chunks[i]; c.t -= dt; if (c.t <= 0) { this.chunks.splice(i, 1); continue; } c.vy -= 22 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; const gy = this.world.y(c.x, c.z) + c.s.y * 0.4; if (c.y < gy) { c.y = gy; c.vy = c.vy < -2 ? -c.vy * 0.35 : 0; c.vx *= 0.6; c.vz *= 0.6; c.sp *= 0.5; } c.rx += c.sp * dt; c.rz += c.sp * 0.7 * dt; const k = Math.min(1, c.t * 2); _m.compose(_p.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(c.rx, c.ry, c.rz)), _s.copy(c.s).multiplyScalar(k)); this.cm.setMatrixAt(n, _m); this.cm.setColorAt(n++, c.col); }
    this.cm.count = n; this.cm.visible = n > 0; if (n) { this.cm.instanceMatrix.needsUpdate = true; this.cm.instanceColor!.needsUpdate = true; }
    this.marks.count = this.mi; this.marks.visible = this.mi > 0; if (this.mi) { this.marks.instanceMatrix.needsUpdate = true; this.mex.needsUpdate = true; }
    this.beams.end();
    for (const l of this.lights) { if (l.t > 0) { l.t -= dt; l.l.intensity = Math.max(0, l.i * (l.t / l.life)); } else l.l.intensity = 0; }
  }
  /** call at the start of every simulated frame */
  beginFrame() { this.mi = 0; this.beams.begin(); }
}
