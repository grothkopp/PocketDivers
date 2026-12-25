import * as THREE from 'three';
import type { Renderer } from '../engine/render';
import { Batch, COOK_HEAD, LIGHTS, shared } from '../gfx/material';
import { cookie, detailTexture, groundTiles } from '../gfx/tiles';
import { props } from '../gfx/props';
import { rnd, withLod } from '../gfx/build';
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
const _white = new THREE.Color(1, 1, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);
let noiseTex: THREE.DataTexture | null = null;

function vnoise(x: number, z: number, seed: number) {
  const h = (i: number, j: number) => { let n = Math.imul(i, 374761393) + Math.imul(j, 668265263) + seed * 1274126177; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const ix = Math.floor(x), iz = Math.floor(z), u = smooth(x - ix), v = smooth(z - iz);
  const a = h(ix, iz), b = h(ix + 1, iz), c = h(ix, iz + 1), d = h(ix + 1, iz + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** metres per picture for the open ground (a) and the path (b), how strongly the planet's colours tint it, how much bare ground shows */
const SURF: Record<number, { a: number; b: number; tint: number; bare: number }> = { 0: { a: 9.5, b: 8, tint: 0.55, bare: 0.5 }, 1: { a: 10, b: 8, tint: 0.4, bare: 0 }, 2: { a: 11, b: 8.5, tint: 0.5, bare: 0.45 }, 3: { a: 10, b: 8, tint: 0.3, bare: 0.35 }, 4: { a: 9, b: 8, tint: 0.4, bare: 0 }, 5: { a: 9, b: 9, tint: 0.35, bare: 0 } };
const AON = 384;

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
  private ao = new Uint8Array(AON * AON).fill(255); private aoTex!: THREE.DataTexture;
  private lastVis = new THREE.Vector2(1e9, 0); private texDirty = 0; private visDirty = false;
  sites: Site[] = [];

  constructor(public R: Renderer, public b: Biome, public seed: number, sites: Site[], roads: [number, number][][]) {
    this.sites = sites;
    const r = rnd(seed);
    this.height(sites, roads);
    this.scatter(r, sites);
    this.tex = new THREE.DataTexture(this.half, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.upload();
    this.aoTex = new THREE.DataTexture(this.ao, AON, AON, THREE.RedFormat); this.aoTex.magFilter = this.aoTex.minFilter = THREE.LinearFilter; this.shade();
    shared.uDet.value = detailTexture(R.gl);
    this.ground = this.makeGround(); this.group.add(this.ground);
    this.makeGrass();
    // what lies beyond, only visible from the falling can
    const far = this.far = new THREE.Mesh(new THREE.RingGeometry(60, 420, 40, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: b.ground[1], roughness: 1 })); far.position.y = 7.6; this.group.add(far);
    this.light();
    this.rebuildBlocked();
    R.scene.add(this.group);
  }

  private far!: THREE.Mesh;
  /** soft darkness where things stand on the ground */
  private shade(cx = 0, cz = 0, R = 200) {
    const K = AON / SIZE, A = this.ao, lo = (v: number) => Math.max(0, Math.floor((v + HALF) * K)), hi = (v: number) => Math.min(AON - 1, Math.ceil((v + HALF) * K));
    for (let j = lo(cz - R); j <= hi(cz + R); j++) A.fill(255, j * AON + lo(cx - R), j * AON + hi(cx + R) + 1);
    for (const p of this.props) {
      if (!p.alive || Math.abs(p.x - cx) > R + 7 || Math.abs(p.z - cz) > R + 7) continue;
      for (const c of p.col.length ? p.col : [[p.x, p.z, 0.3 * p.s]]) {
        const r = c[2], w = Math.min(1.5, 0.35 + r * 0.55 + p.h * 0.08), e = r + w, k = p.col.length ? 0.75 : 0.4;
        for (let j = Math.max(lo(c[1] - e), lo(cz - R)); j <= Math.min(hi(c[1] + e), hi(cz + R)); j++) for (let i = Math.max(lo(c[0] - e), lo(cx - R)); i <= Math.min(hi(c[0] + e), hi(cx + R)); i++) { const d = Math.hypot((i + 0.5) / K - HALF - c[0], (j + 0.5) / K - HALF - c[1]), t = clamp((d - r * 0.8) / (e - r * 0.8), 0, 1), q = j * AON + i; A[q] *= 1 - k * (1 - t) * (1 - t); }
      }
    }
    this.aoTex.needsUpdate = true;
  }
  private light() {
    const { R, b } = this; const d = b.sunDir;
    shared.uCook.value = cookie(R.gl, b.style); shared.uSunXZ.value.set(d[0] / d[1], d[2] / d[1]); shared.uSunDir.value.set(...d).normalize(); shared.uAir.value.setHex(b.sun).lerp(_white, 0.35); shared.uCookK.value.set(b.cook[0], 0, 0, b.cook[1]); const du = new THREE.Color(b.dustTop[0]); shared.uDust.value.set(du.r, du.g, du.b, b.dustTop[1]); R.setEnv(b.id, b.envSky, d);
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
    if (p.col.length) { this.rebuildBlocked(p.x, p.z, 7); this.shade(p.x, p.z, 7); } this.visDirty = true;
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
    const [ta, tb] = groundTiles(this.R.gl, b.style, this.R.quality), S = SURF[b.style];
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uMap: { value: this.tex }, uN: { value: noiseTex }, uAo: { value: this.aoTex }, tA: { value: ta.col }, nA: { value: ta.nrm }, tB: { value: tb.col }, nB: { value: tb.nrm }, c1: C(b.ground[0]), c2: C(b.ground[1]), ch: C(b.hazard), hg: { value: b.hazardGlow }, uTime: shared.uTime, uCook: shared.uCook, uCookK: shared.uCookK, uSunXZ: shared.uSunXZ });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWp; uniform sampler2D uMap, uN, uAo, tA, nA, tB, nB; uniform vec3 c1,c2,ch; uniform float hg,uTime; ${COOK_HEAD} vec3 gEm; vec2 gN; float gR;`)
        .replace('#include <color_fragment>', `
        vec2 w = vWp.xz; vec4 sp = texture2D(uMap, w/${SIZE}.0 + 0.5); vec4 n0 = texture2D(uN, w/62.0), n1 = texture2D(uN, w/19.0 + 0.3);
        float big = n0.r*0.6+n0.g*0.4, md = n1.g*0.5+n1.b*0.5, ao = texture2D(uAo, w/${SIZE}.0 + 0.5).r;
        vec2 ua = w*${(1 / S.a).toFixed(5)}, ub = w*${(1 / S.b).toFixed(5)}; vec4 A = vec4(0.0), B = vec4(0.0), na = vec4(0.0), nb = vec4(0.0);
        float pth = smoothstep(0.22,0.70, sp.b + (md-0.5)*0.55 + ${S.bare.toFixed(2)}*smoothstep(0.55,0.75,n0.b*0.55+md*0.45));
        // most pixels show only one of the two surfaces: read only that one
        if(pth < 0.999) { A = texture2D(tA, ua); na = texture2D(nA, ua); } if(pth > 0.001) { B = texture2D(tB, ub); nb = texture2D(nB, ub); }
        float k = smoothstep(-0.16,0.16, (pth-0.5)*1.5 + (B.a - A.a)*0.55*(1.0-abs(pth*2.0-1.0)*0.6)); k = mix(k, step(0.5,pth), step(0.499,abs(pth-0.5)));
        vec3 tint = mix(c1, c2, smoothstep(0.3,0.7,big*0.6+md*0.4)) * 2.0 / (c1 + c2 + 0.004); tint = mix(vec3(1.0), tint, ${S.tint.toFixed(2)}) * (0.80 + 0.40*n1.r*0.5 + 0.40*n0.a*0.5);
        vec3 col = mix(A.rgb*A.rgb*tint, B.rgb*B.rgb*(0.82+0.36*md), k); vec4 nn = mix(na, nb, k); gN = nn.xy*2.0-1.0; gR = nn.w; gEm = vec3(0.0); float cv = nn.z, hgt = mix(A.a, B.a, k);
        #if STYLE == 3
          float hot = smoothstep(0.54,0.78,n0.g+0.18*(md-0.5))*(1.0-k); gEm += vec3(1.0,0.16,0.02)*hot*pow(1.0-smoothstep(0.02,0.30,A.a),1.5)*(0.85+0.35*sin(uTime*1.7+w.x*0.5+n1.r*9.0)); col = mix(col, col*vec3(1.5,1.1,0.9), hot*0.5);
        #endif
        float hs = sp.a + (md-0.5)*0.35 + (0.5-hgt)*0.10, hz = smoothstep(0.34,0.44, hs), deep = smoothstep(0.40,0.95, hs);
        col *= 1.0 - 0.45*smoothstep(0.16,0.36,hs)*(1.0-hz); gR = mix(gR, gR*0.55, smoothstep(0.18,0.36,hs)); // a wet or burnt rim
        if(hz > 0.0){ vec4 wa = texture2D(uN, w/9.0 + uTime*vec2(0.012,0.007)), wb = texture2D(uN, w/6.3 - uTime*vec2(0.009,0.013)); vec2 rp = (wa.gb - 0.5) + (wb.bg - 0.5);
        #if STYLE == 3
          vec3 cr = texture2D(tA, ua*0.72 + rp*0.012 + uTime*0.0012).rgb; float skin = smoothstep(0.10,0.42, dot(cr,vec3(0.7)) + (wa.r-0.5)*0.7); vec3 lava = mix(vec3(1.0,0.62,0.16), ch, smoothstep(0.0,0.45,skin)); col = mix(col, vec3(0.05,0.03,0.025), hz); gEm = mix(gEm, lava*hg*(1.0-skin*0.93)*(0.7+0.5*wb.g), hz); gN = mix(gN, gN*0.3+rp*0.5, hz); gR = mix(gR, 0.7, hz);
        #elif STYLE == 4
          col = mix(col, ch*0.10, hz); float arc = pow(1.0-min(1.0,abs(wa.g+wb.b-1.0)*9.0),3.0); gEm += ch*hz*(hg*0.16*deep + arc*hg*2.2*(0.4+0.6*step(0.35,fract(uTime*3.1+n1.r*4.0)))); gN = mix(gN, rp*0.28, hz); gR = mix(gR, 0.06, hz);
        #else
          vec3 bed = mix(col, ch, 0.55+0.35*deep)*(1.0-0.35*deep); col = mix(col, bed, hz); gN = mix(gN, rp*${b.style === 2 ? '0.05' : '0.22'}, hz); gR = mix(gR, ${b.style === 5 ? '0.16' : '0.05'}, hz); gEm += ch*hg*hz*deep; float foam = (1.0-smoothstep(0.0,0.05,abs(hs-0.42-0.012*sin(uTime*1.1+w.x))))*${b.style === 1 ? '0.55' : '0.0'}; col = mix(col, vec3(0.95), foam);
        #endif
          cv = mix(cv, 1.0, hz); }
        diffuseColor.rgb = col*(0.45+0.55*ao); gR = mix(gR, 1.0, (1.0-ao)*0.3);`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR, 0.04, 1.0);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(gN.x, 0.0, gN.y, 0.0)).xyz);')
        .replace('#include <lights_fragment_begin>', LIGHTS)
        .replace('#include <aomap_fragment>', '{ float oc = cv*ao; reflectedLight.indirectDiffuse *= oc; reflectedLight.indirectSpecular *= oc*oc; reflectedLight.directDiffuse *= 0.55+0.45*cv; }')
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
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(up, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill(0).flatMap((_, i) => { const a = Math.floor(i / 5) * 2.4 + 0.9; return [Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55]; }), 3)); g.setIndex(idx);
    const off = new Float32Array(count * 4); for (let i = 0; i < count; i++) { off[i * 4] = r() * T; off[i * 4 + 1] = r() * T; off[i * 4 + 2] = r() * 6.28; off[i * 4 + 3] = r(); }
    g.setAttribute('iOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
    const U = this.grassU = { uMap: { value: this.tex }, uN: { value: noiseTex }, uC: { value: new THREE.Vector2() }, uPush: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) }, uAo: { value: this.aoTex }, uCook: shared.uCook, uCookK: shared.uCookK, uSunXZ: shared.uSunXZ, cr: { value: new THREE.Color(g0.root) }, ct: { value: new THREE.Color(g0.tip) }, uTime: shared.uTime };
    m.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec4 iOff; attribute float aT; uniform sampler2D uMap,uN,uAo; uniform vec2 uC; uniform vec3 uPush[8]; uniform float uTime; varying float vT; varying vec3 vR; varying vec3 vWp;`)
        .replace('#include <beginnormal_vertex>', 'float gc=cos(iOff.z), gs=sin(iOff.z); vec3 objectNormal = vec3(normal.x*gc-normal.z*gs, normal.y, normal.x*gs+normal.z*gc);')
        .replace('#include <begin_vertex>', `
        vec2 o = uC + mod(iOff.xy - uC, ${T}.0) - ${T / 2}.0; vec4 sp = texture2D(uMap, o/${SIZE}.0+0.5);
        float keep = step(iOff.w*0.96+0.02, sp.g); float sc = keep * ${g0.h.toFixed(2)} * (0.6+0.7*fract(iOff.w*7.31)) * (0.55+0.45*sp.g);
        float cs=cos(iOff.z), sn=sin(iOff.z); vec3 transformed = vec3(position.x*cs-position.z*sn, position.y, position.x*sn+position.z*cs) * vec3(min(sc*1.2,1.0),sc,min(sc*1.2,1.0));
        float wind = (sin(uTime*1.6+o.x*0.35+o.y*0.22)+0.5*sin(uTime*3.7+o.x*1.1))*0.13*${g0.bend.toFixed(2)}; vec2 pu = vec2(wind, wind*0.6);
        for(int i=0;i<8;i++){ vec2 d = o-uPush[i].xy; float l = length(d); float q = max(0.0, 1.0-l/max(uPush[i].z,0.01)); pu += d/max(l,0.05)*q*0.95; transformed.y *= 1.0-q*0.65*aT; }
        transformed.xz += pu*aT*aT*sc; transformed += vec3(o.x, sp.r, o.y); vT = aT; vR = vec3(fract(iOff.w*13.7), texture2D(uN, o/27.0).g, texture2D(uAo, o/${SIZE}.0+0.5).r); vWp = transformed;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vR; varying vec3 vWp; uniform vec3 cr,ct; ' + COOK_HEAD).replace('#include <color_fragment>', 'vec3 tip = mix(ct, ct*vec3(1.12,0.96,0.62), smoothstep(0.5,0.85,vR.y+vR.x*0.35-0.2)); diffuseColor.rgb = mix(cr, tip, vT*(0.5+0.6*vR.x)) * (0.30+0.70*vT) * (0.45+0.55*vR.z) * (0.85+0.3*vR.x);').replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_begin>', LIGHTS)
        // light falling through the blade from behind
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * vT * 0.10 * vR.z;');
    };
    m.customProgramCacheKey = () => 'grass' + b.id;
    this.grass = new THREE.Mesh(g, m); this.grass.frustumCulled = false; this.grass.receiveShadow = true; this.group.add(this.grass);
  }
  push(i: number, x: number, z: number, r: number) { if (this.grassU && i < 8) this.grassU.uPush.value[i].set(x, z, r); }

  update(dt: number, cx: number, cz: number) {
    if (this.grassU) this.grassU.uC.value.set(cx, cz); { const t = shared.uTime.value, k = shared.uCookK.value, s = this.b.cook[2]; k.y = Math.sin(t * 0.21) * 0.02 * s + (s > 1 ? t * 0.004 : 0); k.z = Math.sin(t * 0.33) * 0.013 * s; }
    if (this.texDirty > 0 && (this.texDirty -= dt) <= 0) { this.texDirty = 0; this.upload(); }
    const R = this.R; R.sun.target.position.set(cx, 0, cz); const d = this.b.sunDir; R.sun.position.set(cx + d[0] * 45, d[1] * 45, cz + d[2] * 45);
    if (this.visDirty || Math.hypot(cx - this.lastVis.x, cz - this.lastVis.y) > 2.5) {
      this.visDirty = false; this.lastVis.set(cx, cz); for (const b of this.batches.values()) b.begin();
      for (const p of this.props) { if (!p.alive || Math.abs(p.x - cx) > 27 + p.s * 2 || p.z - cz > 17 + p.s * 2 || p.z - cz < -30) continue; let b = this.batches.get(p.kind); if (!b) { b = new Batch(withLod(props[p.kind].make), 90, { fade: true }); this.batches.set(p.kind, b); this.group.add(b.mesh); } b.add(p.m, 0, 0, 0, 0); }
      for (const b of this.batches.values()) b.end();
    }
  }
  dispose() { this.R.scene.remove(this.group); this.far.geometry.dispose(); (this.far.material as THREE.Material).dispose(); for (const b of this.batches.values()) b.dispose(); this.ground.geometry.dispose(); (this.ground.material as THREE.Material).dispose(); if (this.grass) { this.grass.geometry.dispose(); (this.grass.material as THREE.Material).dispose(); } this.tex.dispose(); this.aoTex.dispose(); }
}
export const clamp = (v: number, a: number, b: number) => v < a ? a : v > b ? b : v;
export function segDist(x: number, z: number, a: [number, number], b: [number, number]) { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
