import * as THREE from 'three';
import type { Renderer } from '../engine/render';
import { Batch, shared } from '../gfx/material';
import { props } from '../gfx/props';
import { rnd } from '../gfx/models';
import type { Biome } from './biomes';

export const SIZE = 128, HALF = SIZE / 2, RADIUS = 47;

export interface Prop { kind: string; x: number; z: number; rot: number; s: number; hp: number; m: THREE.Matrix4; col: [number, number, number][]; alive: boolean; h: number; shake: number }
export interface Site { x: number; z: number; r: number; tag: string }

function noiseTexture(): THREE.DataTexture {
  // Four tiling value-noise octaves, one per channel.
  const N = 256, d = new Uint8Array(N * N * 4), r = rnd(77);
  const cells = [8, 16, 48, 128];
  cells.forEach((c, ch) => {
    const g = Array.from({ length: c * c }, () => r()), k = N / c;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fx = x / k, fy = y / k, ix = Math.floor(fx), iy = Math.floor(fy), u = smooth(fx - ix), v = smooth(fy - iy);
      const a = g[(iy % c) * c + (ix % c)], b = g[(iy % c) * c + ((ix + 1) % c)], e = g[((iy + 1) % c) * c + (ix % c)], f = g[((iy + 1) % c) * c + ((ix + 1) % c)];
      d[(y * N + x) * 4 + ch] = 255 * (a + (b - a) * u + (e - a) * v + (a - b - e + f) * u * v);
    }
  });
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
let noiseTex: THREE.DataTexture | null = null;

function vnoise(x: number, z: number, seed: number) {
  const h = (i: number, j: number) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed * 1274126177; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const ix = Math.floor(x), iz = Math.floor(z), u = smooth(x - ix), v = smooth(z - iz);
  const a = h(ix, iz), b = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export class World {
  group = new THREE.Group();
  data = new Float32Array(SIZE * SIZE * 4); // height, grass, path, hazard
  private half = new Uint16Array(SIZE * SIZE * 4);
  private tex: THREE.DataTexture;
  props: Prop[] = [];
  private batches = new Map<string, Batch>();
  private cells = new Map<number, Prop[]>();
  private grass: THREE.Mesh | null = null; private grassU: any = null;
  private ground: THREE.Mesh;
  blocked = new Uint8Array(SIZE * SIZE);
  flow = new Uint16Array(SIZE * SIZE); private queue = new Int32Array(SIZE * SIZE);
  private lastVis = new THREE.Vector2(1e9, 0); private texDirty = 0; private visDirty = false;
  sites: Site[] = [];

  constructor(public R: Renderer, public b: Biome, public seed: number, sites: Site[], roads: [number, number][][]) {
    this.sites = sites;
    const r = rnd(seed);
    this.height(sites, roads);
    this.scatter(r, sites);
    this.tex = new THREE.DataTexture(this.half, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.upload();
    this.ground = this.makeGround(); this.group.add(this.ground);
    this.makeGrass();
    // what lies beyond, only visible from the falling can
    const far = this.far = new THREE.Mesh(new THREE.RingGeometry(60, 420, 40, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: b.ground[1], roughness: 1 })); far.position.y = 7.6; this.group.add(far);
    this.light();
    this.rebuildBlocked();
    R.scene.add(this.group);
  }

  private far!: THREE.Mesh;
  private light() {
    const { R, b } = this;
    R.sun.color.setHex(b.sun); R.sun.intensity = b.sunI; R.hemi.color.setHex(b.sky); R.hemi.groundColor.setHex(b.gnd); R.hemi.intensity = b.hemiI;
    R.scene.environmentIntensity = b.env;
    const f = R.scene.fog as THREE.Fog; f.color.setHex(b.fog); f.near = b.fogNear; f.far = b.fogFar; R.scene.background = new THREE.Color(b.fog);
    shared.uRim.value.setHex(b.rim); shared.uRimK.value = b.rimK; R.grade(b.grade);
  }

  private height(sites: Site[], roads: [number, number][][]) {
    const { data, b, seed } = this;
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const x = i - HALF + 0.5, z = j - HALF + 0.5, k = (j * SIZE + i) * 4;
      let flat = 1, path = 0;
      for (const s of sites) { const d = Math.hypot(x - s.x, z - s.z); flat = Math.min(flat, clamp((d - s.r) / 6, 0, 1)); path = Math.max(path, 0.9 * (1 - clamp((d - s.r * 0.55) / (s.r * 0.45), 0, 1))); }
      const wob = (vnoise(x * 0.18, z * 0.18, seed + 5) - 0.5) * 3.4;
      for (const rd of roads) for (let q = 0; q < rd.length - 1; q++) path = Math.max(path, 1 - clamp((segDist(x, z, rd[q], rd[q + 1]) + wob - 1.0) / 1.3, 0, 1));
      const n = vnoise(x * 0.055, z * 0.055, seed) * 0.7 + vnoise(x * 0.14, z * 0.14, seed + 1) * 0.3;
      const D = Math.hypot(x, z), rim = Math.max(0, D - RADIUS - 0.5);
      data[k] = (n - 0.5) * b.hills * 2 * (0.25 + 0.75 * smooth(flat)) + Math.min(9, rim * rim * 0.045 + rim * 0.35);
      const patch = clamp((vnoise(x * 0.09, z * 0.09, seed + 2) - 0.3) * 2.6, 0, 1);
      data[k + 1] = b.grass.dens * patch * (1 - path) * (0.35 + 0.65 * flat);
      data[k + 2] = path;
      const hz = vnoise(x * 0.11, z * 0.11, seed + 9);
      data[k + 3] = D < RADIUS ? clamp((hz - 0.77) * 9, 0, 1) * flat * (1 - path) : 0;
      if (data[k + 3] > 0.3) data[k + 1] = 0;
    }
  }
  private at(x: number, z: number, ch: number) {
    const fx = clamp(x + HALF - 0.5, 0, SIZE - 1.001), fz = clamp(z + HALF - 0.5, 0, SIZE - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, d = this.data, k = (j * SIZE + i) * 4 + ch;
    const a = d[k], b = d[k + 4], c = d[k + SIZE * 4], e = d[k + SIZE * 4 + 4];
    return a + (b - a) * u + (c - a) * v + (a - b - c + e) * u * v;
  }
  y(x: number, z: number) { return this.at(x, z, 0); }
  hazard(x: number, z: number) { return this.at(x, z, 3); }

  private scatter(r: () => number, sites: Site[]) {
    const b = this.b, pick = (l: [string, number, number, number][]) => { let t = l.reduce((a, c) => a + c[1], 0) * r(); for (const c of l) { t -= c[1]; if (t <= 0) return c; } return l[0]; };
    const free = (x: number, z: number, rad: number, pathMax: number) => {
      if (this.at(x, z, 2) > pathMax) return false;
      for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r + rad + 0.6) return false;
      for (const p of this.near(x, z, 6)) { const pr = Math.max(0.4, ...p.col.map(c => Math.hypot(c[0] - p.x, c[1] - p.z) + c[2])); if (Math.hypot(p.x - x, p.z - z) < rad + pr + 0.5) return false; }
      return true;
    };
    const put = (l: [string, number, number, number][], n: number, pathMax: number, gap: number, maxR = RADIUS + 1) => {
      for (let i = 0, tries = 0; i < n && tries < n * 14; tries++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * maxR, x = Math.cos(a) * d, z = Math.sin(a) * d, c = pick(l), s = c[2] + r() * (c[3] - c[2]), def = props[c[0]];
        const rad = Math.max(0.35, ...def.col.map(q => Math.hypot(q[0], q[1]) + q[2])) * s;
        if (!free(x, z, rad + gap, pathMax)) continue;
        this.addProp(c[0], x, z, r() * 7, s); i++;
      }
    };
    put(b.big, 46, 0.25, 1.5); put(b.mid, 130, 0.45, 0.8); put(b.small, 190, 0.8, 0.1);
    // The edge of the map: things too large for a pocket-sized soldier to question.
    for (let a = 0; a < Math.PI * 2;) { const w = b.wall[(r() * b.wall.length) | 0], s = w[1] + r() * (w[2] - w[1]), d = RADIUS + 3.6 + r() * 2.6 + s; this.addProp(w[0], Math.cos(a) * d, Math.sin(a) * d, r() * 7, s, true); a += (1.5 + s * 1.45) / RADIUS; }
    for (let i = 0; i < 60; i++) { const a = r() * 7, d = RADIUS + 1.5 + r() * 12, c = pick(b.mid); this.addProp(c[0], Math.cos(a) * d, Math.sin(a) * d, r() * 7, c[3] * (1 + r()), true); }
  }
  addProp(kind: string, x: number, z: number, rot: number, s: number, tough = false) {
    const def = props[kind], c = Math.cos(rot), sn = Math.sin(rot);
    const p: Prop = { kind, x, z, rot, s, hp: tough || def.hp === 0 ? Infinity : def.hp * s, alive: true, h: def.h * s, shake: 0, m: new THREE.Matrix4().compose(new THREE.Vector3(x, this.y(x, z) - 0.05, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0)), new THREE.Vector3(s, s, s)), col: def.col.map(q => [x + (q[0] * c + q[1] * sn) * s, z + (-q[0] * sn + q[1] * c) * s, q[2] * s]) };
    this.props.push(p);
    const k = this.cell(x, z); let l = this.cells.get(k); if (!l) this.cells.set(k, l = []); l.push(p);
    return p;
  }
  private cell(x: number, z: number) { return (Math.floor((x + 80) / 6)) * 64 + Math.floor((z + 80) / 6); }
  private _near: Prop[] = [];
  near(x: number, z: number, r: number): Prop[] {
    const out = this._near; out.length = 0; const n = Math.ceil(r / 6), ci = Math.floor((x + 80) / 6), cj = Math.floor((z + 80) / 6);
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const l = this.cells.get(i * 64 + j); if (l) for (const p of l) if (p.alive) out.push(p); }
    return out;
  }
  killProp(p: Prop) {
    p.alive = false; const l = this.cells.get(this.cell(p.x, p.z)); if (l) l.splice(l.indexOf(p), 1);
    if (p.col.length) { this.rebuildBlocked(p.x, p.z, 7); } this.visDirty = true;
  }
  rebuildBlocked(cx = 0, cz = 0, R = 200) {
    const i0 = Math.max(0, Math.floor(cx - R + HALF)), i1 = Math.min(SIZE - 1, Math.ceil(cx + R + HALF)), j0 = Math.max(0, Math.floor(cz - R + HALF)), j1 = Math.min(SIZE - 1, Math.ceil(cz + R + HALF));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) this.blocked[j * SIZE + i] = Math.hypot(i - HALF + 0.5, j - HALF + 0.5) > RADIUS + 0.5 ? 1 : 0;
    for (const p of this.props) { if (!p.alive || Math.abs(p.x - cx) > R + 6 || Math.abs(p.z - cz) > R + 6) continue; for (const c of p.col) { const rr = c[2] + 0.35; for (let j = Math.max(j0, Math.floor(c[1] - rr + HALF)); j <= Math.min(j1, c[1] + rr + HALF); j++) for (let i = Math.max(i0, Math.floor(c[0] - rr + HALF)); i <= Math.min(i1, c[0] + rr + HALF); i++) if (Math.hypot(i - HALF + 0.5 - c[0], j - HALF + 0.5 - c[1]) < rr) this.blocked[j * SIZE + i] = 1; } }
  }
  /** Breadth-first distances to the target, shared by every walking enemy. */
  computeFlow(x: number, z: number) {
    const f = this.flow, q = this.queue, B = this.blocked; f.fill(65535);
    const s = clamp(Math.floor(z + HALF), 1, SIZE - 2) * SIZE + clamp(Math.floor(x + HALF), 1, SIZE - 2); let h = 0, t = 0; q[t++] = s; f[s] = 0;
    while (h < t) { const c = q[h++], d = f[c] + 1; for (const o of [1, -1, SIZE, -SIZE]) { const n = c + o; if (n < 0 || n >= f.length || f[n] !== 65535 || B[n]) continue; f[n] = d; q[t++] = n; } }
  }
  flowDir(x: number, z: number, out: { x: number; z: number }) {
    const i = clamp(Math.floor(x + HALF), 1, SIZE - 2), j = clamp(Math.floor(z + HALF), 1, SIZE - 2), f = this.flow; let bx = 0, bz = 0, best = f[j * SIZE + i];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const v = f[(j + dj) * SIZE + i + di]; if (v === 65535) continue; if (di && dj && (f[j * SIZE + i + di] === 65535 || f[(j + dj) * SIZE + i] === 65535)) continue; const c = v + (di && dj ? 0.4 : 0); if (c < best) { best = c; bx = di; bz = dj; } }
    const l = Math.hypot(bx, bz) || 1; out.x = bx / l; out.z = bz / l; return best < 65535 && (bx !== 0 || bz !== 0);
  }
  /** Pushes a circle out of all prop colliders and back into the arena. */
  collide(p: { x: number; z: number }, r: number, minH = 0) {
    let hit = false;
    for (const q of this.near(p.x, p.z, 6)) { if (q.h < minH) continue; for (const c of q.col) { const dx = p.x - c[0], dz = p.z - c[1], d = Math.hypot(dx, dz), m = r + c[2]; if (d < m && d > 1e-4) { p.x = c[0] + dx / d * m; p.z = c[1] + dz / d * m; hit = true; } } }
    const D = Math.hypot(p.x, p.z), lim = RADIUS - r + 0.4; if (D > lim) { p.x *= lim / D; p.z *= lim / D; hit = true; }
    return hit;
  }
  /** first prop hit by a point at height y */
  hitProp(x: number, y: number, z: number): Prop | null {
    for (const q of this.near(x, z, 3)) if (q.col.length && y < this.y(q.x, q.z) + q.h) for (const c of q.col) if ((x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2] * c[2]) return q;
    return null;
  }
  blockedLine(x0: number, z0: number, x1: number, z1: number) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d); for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; for (const q of this.near(x, z, 2)) if (q.h > 1.3) for (const c of q.col) if ((x - c[0]) ** 2 + (z - c[1]) ** 2 < c[2] * c[2] * 0.7) return true; } return false;
  }
  scorch(x: number, z: number, r: number) {
    for (let j = Math.floor(z - r + HALF); j <= z + r + HALF; j++) for (let i = Math.floor(x - r + HALF); i <= x + r + HALF; i++) { if (i < 0 || j < 0 || i >= SIZE || j >= SIZE) continue; const d = Math.hypot(i - HALF + 0.5 - x, j - HALF + 0.5 - z); if (d < r) { const k = (j * SIZE + i) * 4; this.data[k + 1] *= clamp((d / r - 0.55) * 2.2, 0, 1); this.data[k + 2] = Math.max(this.data[k + 2], 0.55 * (1 - d / r)); } }
    this.texDirty = this.texDirty || 0.15;
  }
  private upload() { for (let i = 0; i < this.data.length; i++) this.half[i] = THREE.DataUtils.toHalfFloat(this.data[i]); this.tex.needsUpdate = true; }

  private makeGround() {
    noiseTex ??= noiseTexture();
    const N = 128, g = new THREE.PlaneGeometry(SIZE, SIZE, N, N).rotateX(-Math.PI / 2), p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setY(i, this.y(p.getX(i), p.getZ(i)));
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); if (Math.abs(x) > HALF - 0.1) p.setX(i, Math.sign(x) * 230); if (Math.abs(z) > HALF - 0.1) p.setZ(i, Math.sign(z) * 230); } // the last row reaches past the fog, or the landing shows the edge of the world
    g.computeVertexNormals();
    const b = this.b, C = (h: number) => ({ value: new THREE.Color(h) });
    const m = new THREE.MeshStandardMaterial({ roughness: b.rough, metalness: 0 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uMap: { value: this.tex }, uN: { value: noiseTex }, c1: C(b.ground[0]), c2: C(b.ground[1]), c3: C(b.ground[2]), cp: C(b.path), ch: C(b.hazard), hg: { value: b.hazardGlow }, uTime: shared.uTime });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; uniform sampler2D uMap, uN; uniform vec3 c1,c2,c3,cp,ch; uniform float hg,uTime; vec3 gEm; float gR;`)
        .replace('#include <color_fragment>', `
        vec2 w = vW.xz; vec4 sp = texture2D(uMap, w/${SIZE}.0 + 0.5);
        vec4 n0 = texture2D(uN, w/62.0), n1 = texture2D(uN, w/19.0 + 0.3), n2 = texture2D(uN, w/7.0);
        float big = n0.r*0.6+n0.g*0.4, md = n1.g*0.5+n1.b*0.5, fine = n2.g*0.35+n2.b*0.5+n2.a*0.15;
        vec3 col = mix(c1, c2, smoothstep(0.35,0.65,big*0.65+md*0.35)); col = mix(col, c3, smoothstep(0.58,0.78,md*0.7+n0.b*0.3)*0.6);
        float bump = fine; gEm = vec3(0.0); gR = 1.0;
        float pth = smoothstep(0.25,0.62, sp.b + (md-0.5)*0.5);
        #if STYLE == 1
          float rp = sin((w.x*0.8+w.y*1.7) + n0.r*18.0 + n1.r*4.0); col *= 0.93+0.07*rp; bump += rp*0.35;
        #elif STYLE == 2
          float ck = abs(n1.g-0.5); float cr = 1.0-smoothstep(0.0,0.02,ck); col = mix(col, vec3(0.42,0.66,0.85), cr*0.5); gR = mix(0.45,1.5,smoothstep(0.35,0.6,md)); col += step(0.93,n2.a*fine*1.45)*0.25;
        #elif STYLE == 3
          float ck = abs(n1.g*0.6+n2.r*0.4-0.5); float cr = 1.0-smoothstep(0.0,0.045,ck); float hot = smoothstep(0.5,0.72,n0.g)*(1.0-pth); gEm += vec3(1.0,0.25,0.04)*cr*hot*(0.42+0.25*sin(uTime*1.7+w.x*0.4)); bump += -cr;
        #elif STYLE == 4
          vec2 tl = abs(fract(w/9.0)-0.5); float ln = smoothstep(0.482,0.495,max(tl.x,tl.y)); col *= 1.0-ln*0.45; bump -= ln*0.8; gR = mix(0.35,1.15,smoothstep(0.4,0.62,md)); col *= 0.9+0.2*step(0.5,fract(floor(w.x/9.0+0.5)*0.37+floor(w.y/9.0+0.5)*0.61));
        #elif STYLE == 5
          col += step(0.9,n2.a*fine*1.4)*0.15;
        #endif
        vec3 pc = cp*(0.82+0.36*fine);
        #if STYLE == 5
          float pl = fract(w.x/2.4); pc = cp*(0.75+0.25*n1.b+0.12*sin(w.y*2.0+n1.r*20.0)); pc *= 0.72+0.28*smoothstep(0.0,0.05,pl)*smoothstep(1.0,0.95,pl);
        #endif
        col = mix(col, pc, pth*0.92);
        float hz = smoothstep(0.3,0.5, sp.a + (md-0.5)*0.35); float he = hz*(1.0-smoothstep(0.55,0.95,sp.a+(md-0.5)*0.35));
        col = mix(col, ch*(0.8+0.4*fine), hz); gEm += ch*hg*hz*(0.55+0.45*sin(uTime*2.0+md*16.0+w.x))*(0.5+n2.g); 
        #if STYLE == 0 || STYLE == 1
          gR = mix(gR, 0.12, hz); bump = mix(bump, 0.5, hz);
        #elif STYLE == 2 || STYLE == 5
          gR = mix(gR, 0.1, hz); bump = mix(bump, 0.5, hz);
        #endif
        col *= 0.9+0.2*fine; diffuseColor.rgb = col;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness * gR, 0.08, 1.0);')
        .replace('#include <normal_fragment_maps>', `{ vec2 dB = vec2(dFdx(bump), dFdy(bump)); vec3 sx = dFdx(vViewPosition), sy = dFdy(vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); vec3 gd = sign(dt)*(dB.x*r1+dB.y*r2); normal = normalize(abs(dt)*normal - 0.11*gd); }`)
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEm;');
    };
    m.defines = { ...(m.defines ?? {}), STYLE: b.style }; m.customProgramCacheKey = () => 'ground' + b.style;
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; return mesh;
  }

  private makeGrass() {
    const b = this.b, g0 = b.grass; if (g0.dens <= 0) return;
    const count = Math.round((this.R.quality === 0 ? 2600 : this.R.quality === 1 ? 5200 : 8000) * (g0.dens > 0.5 ? 1 : 0.5)), T = 44;
    const pos: number[] = [], up: number[] = []; const r = rnd(12), idx: number[] = [];
    for (let k = 0; k < 5; k++) { const a = k * 2.4 + r(), lean = 0.16 + r() * 0.3, h = 0.65 + r() * 0.5, ox = Math.cos(a) * 0.14, oz = Math.sin(a) * 0.14, wx = -Math.sin(a + 0.6), wz = Math.cos(a + 0.6), w = g0.w; const B = pos.length / 3; for (const [t, ww] of [[0, 1], [0.5, 0.75], [1, 0]]) { const bx = ox + Math.cos(a) * lean * t * t * h, bz = oz + Math.sin(a) * lean * t * t * h; pos.push(bx - wx * w * ww, t * h, bz - wz * w * ww); up.push(t); if (ww > 0) { pos.push(bx + wx * w * ww, t * h, bz + wz * w * ww); up.push(t); } } idx.push(B, B + 1, B + 2, B + 1, B + 3, B + 2, B + 2, B + 3, B + 4); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(up, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3)); g.setIndex(idx);
    const off = new Float32Array(count * 4); for (let i = 0; i < count; i++) { off[i * 4] = r() * T; off[i * 4 + 1] = r() * T; off[i * 4 + 2] = r() * 6.28; off[i * 4 + 3] = r(); }
    g.setAttribute('iOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    const U = this.grassU = { uMap: { value: this.tex }, uN: { value: noiseTex }, uC: { value: new THREE.Vector2() }, uPush: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) }, cr: { value: new THREE.Color(g0.root) }, ct: { value: new THREE.Color(g0.tip) }, uTime: shared.uTime };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 iOff; attribute float aT; uniform sampler2D uMap,uN; uniform vec2 uC; uniform vec3 uPush[8]; uniform float uTime; varying float vT; varying float vR;`)
        .replace('#include <begin_vertex>', `
        vec2 o = uC + mod(iOff.xy - uC, ${T}.0) - ${T / 2}.0; vec4 sp = texture2D(uMap, o/${SIZE}.0+0.5);
        float keep = step(iOff.w*0.96+0.02, sp.g); float sc = keep * ${g0.h.toFixed(2)} * (0.6+0.7*fract(iOff.w*7.31)) * (0.55+0.45*sp.g);
        float cs=cos(iOff.z), sn=sin(iOff.z); vec3 transformed = vec3(position.x*cs-position.z*sn, position.y, position.x*sn+position.z*cs) * vec3(min(sc*1.2,1.0),sc,min(sc*1.2,1.0));
        float wind = (sin(uTime*1.6+o.x*0.35+o.y*0.22)+0.5*sin(uTime*3.7+o.x*1.1))*0.13*${g0.bend.toFixed(2)}; vec2 pu = vec2(wind, wind*0.6);
        for(int i=0;i<8;i++){ vec2 d = o-uPush[i].xy; float l = length(d); float q = max(0.0, 1.0-l/max(uPush[i].z,0.01)); pu += d/max(l,0.05)*q*0.95; transformed.y *= 1.0-q*0.65*aT; }
        transformed.xz += pu*aT*aT*sc; transformed += vec3(o.x, sp.r, o.y); vT = aT; vR = fract(iOff.w*13.7);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying float vR; uniform vec3 cr,ct;').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(cr, ct, vT*(0.55+0.6*vR)) * (0.55+0.45*vT);').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => 'grass' + b.id;
    this.grass = new THREE.Mesh(g, m); this.grass.frustumCulled = false; this.grass.receiveShadow = true; this.group.add(this.grass);
  }
  push(i: number, x: number, z: number, r: number) { if (this.grassU && i < 8) this.grassU.uPush.value[i].set(x, z, r); }

  update(dt: number, cx: number, cz: number) {
    if (this.grassU) this.grassU.uC.value.set(cx, cz);
    if (this.texDirty > 0 && (this.texDirty -= dt) <= 0) { this.texDirty = 0; this.upload(); }
    const R = this.R; R.sun.target.position.set(cx, 0, cz); const d = this.b.sunDir; R.sun.position.set(cx + d[0] * 45, d[1] * 45, cz + d[2] * 45);
    if (this.visDirty || Math.hypot(cx - this.lastVis.x, cz - this.lastVis.y) > 2.5) {
      this.visDirty = false; this.lastVis.set(cx, cz); for (const b of this.batches.values()) b.begin();
      for (const p of this.props) { if (!p.alive || Math.abs(p.x - cx) > 27 + p.s * 2 || p.z - cz > 17 + p.s * 2 || p.z - cz < -30) continue; let b = this.batches.get(p.kind); if (!b) { b = new Batch(props[p.kind].make(), 90, { fade: true }); this.batches.set(p.kind, b); this.group.add(b.mesh); } b.add(p.m, 0, 0, 0, 0); }
      for (const b of this.batches.values()) b.end();
    }
  }
  dispose() { this.R.scene.remove(this.group); this.far.geometry.dispose(); (this.far.material as THREE.Material).dispose(); for (const b of this.batches.values()) b.dispose(); this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose(); if (this.grass) { this.grass.geometry.dispose(); (this.grass.material as THREE.Material).dispose(); } this.tex.dispose(); }
}
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export function segDist(x: number, z: number, a: [number, number], b: [number, number]) { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
