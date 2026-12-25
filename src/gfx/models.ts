import * as THREE from 'three';
import { Build, A, M, chisel, rnd, sheet } from './build';
export { rnd };

const PI = Math.PI;

/** The helmet of the entire armed forces: a crimped bottle cap. */
export function crownCap(r: number, h: number, teeth = 21): THREE.BufferGeometry {
  const n = teeth * 4, pos: number[] = [0, h * 1.02, 0], idx: number[] = [];
  // radius, height, depth of the crimp
  const rings = [[0.5, 1.02, 0], [0.74, 1.0, 0], [0.86, 0.93, 0], [0.93, 0.78, 0.004], [0.97, 0.55, 0.016], [1.03, 0.25, 0.034], [1.1, 0.02, 0.05], [1.12, -0.03, 0.05], [1.06, -0.02, 0.045]];
  for (const [k, y, c] of rings) for (let i = 0; i < n; i++) { const a = i / n * PI * 2, w = Math.cos(i / 4 * PI * 2), R = r * (k + c * (w > 0 ? w * 0.8 : w)); pos.push(Math.cos(a) * R, y * h, Math.sin(a) * R); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; idx.push(0, 1 + j, 1 + i); for (let q = 0; q < rings.length - 1; q++) { const a = 1 + q * n, b = a + n; idx.push(a + i, a + j, b + j, a + i, b + j, b + i); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const capGeo = crownCap(0.43, 0.24);

export interface Skin { cap: number; capMark: number; suit: number; plate: number; visor: number }

export const soldierHip = 0.72, soldierShoulder = 1.22;
/** Player and colleague body parts; animated as rigid limbs. */
export function soldierParts(s: Skin) {
  const dark = 0x23262b, strap = 0x5b4a36, C = { m: M.CLOTH, gloss: 0.05 }, L = { m: M.WAX, gloss: 0.3 };
  const pale = new THREE.Color(s.plate).lerp(new THREE.Color(0xffffff), 0.25).getHex();
  const body = new Build();
  body.cap(0.27, 0.34, s.suit, { p: [0, 1.0, 0], s: [1.08, 1, 0.86], ...C });
  // vest: front and back shell with rivets, ribs and a name tape
  body.box(0.54, 0.4, 0.2, s.plate, { p: [0, 1.13, 0.13], bev: 0.08, gloss: 0.55, top: pale }).box(0.52, 0.4, 0.16, s.plate, { p: [0, 1.13, -0.12], bev: 0.07, gloss: 0.55 }).box(0.36, 0.07, 0.05, s.plate, { p: [0, 0.98, 0.225], bev: 0.02, gloss: 0.55 }).box(0.3, 0.06, 0.05, s.plate, { p: [0, 0.905, 0.21], bev: 0.02, gloss: 0.55 });
  for (const x of [-1, 1]) { body.box(0.1, 0.44, 0.045, strap, { p: [x * 0.17, 1.16, 0.225], r: [0, 0, x * 0.1], bev: 0.012, ...C }).box(0.12, 0.05, 0.06, 0x9aa1a8, { p: [x * 0.175, 1.22, 0.24], bev: 0.012, gloss: 1 }).box(0.1, 0.04, 0.5, strap, { p: [x * 0.17, 1.36, 0], bev: 0.012, ...C }); for (const y of [1.28, 0.99]) body.cyl(0.018, 0.018, 0.02, 0xb8bec4, { p: [x * 0.24, y, 0.23], r: [PI / 2, 0, 0], seg: 6, gloss: 1 }); }
  body.box(0.2, 0.12, 0.05, s.cap, { p: [0.03, 1.13, 0.245], bev: 0.015, gloss: 0.6 }).ext(starPts(0.045, 0.02, 5), 0.02, 0xfff6e2, { p: [0.03, 1.13, 0.275] });
  body.tor(0.17, 0.05, s.suit, { p: [0, 1.38, 0], r: [PI / 2, 0, 0], s: [1.1, 0.95, 1], ...C });
  body.box(0.58, 0.1, 0.44, strap, { p: [0, 0.8, 0], bev: 0.03, ...L }).box(0.12, 0.09, 0.03, 0xc9a24a, { p: [0, 0.8, 0.225], bev: 0.012, gloss: 1 });
  for (const x of [-0.2, 0.2]) body.box(0.14, 0.16, 0.1, 0x6d5a41, { p: [x, 0.77, 0.25], bev: 0.03, ...C }).box(0.15, 0.06, 0.11, 0x7f6b4e, { p: [x, 0.83, 0.253], bev: 0.02, ...C }).cyl(0.014, 0.014, 0.02, 0xb8bec4, { p: [x, 0.8, 0.31], r: [PI / 2, 0, 0], seg: 6, gloss: 1 });
  body.cyl(0.05, 0.05, 0.16, 0xd9342b, { p: [-0.31, 0.78, 0.08], gloss: 0.7 }).cyl(0.03, 0.03, 0.05, dark, { p: [-0.31, 0.88, 0.08] }).box(0.09, 0.18, 0.14, dark, { p: [0.31, 0.76, 0.02], bev: 0.025, gloss: 0.3 });
  // backpack: a matchbox with a rolled wet wipe on top, a mess tin and a lamp
  body.box(0.48, 0.5, 0.24, 0xc9a26a, { p: [0, 1.12, -0.33], bev: 0.02, m: M.PAPER }).box(0.44, 0.03, 0.2, 0xf0e2c0, { p: [0, 1.375, -0.33], bev: 0.008, m: M.PAPER });
  body.box(0.49, 0.2, 0.25, s.cap, { p: [0, 1.14, -0.33], bev: 0.012, gloss: 0.4, m: M.PAPER }).ext(starPts(0.075, 0.034, 5), 0.02, 0xfff6e2, { p: [0, 1.14, -0.46], r: [0, PI, 0] }).box(0.02, 0.44, 0.2, 0x5a2a20, { p: [0.245, 1.12, -0.33], bev: 0.004, m: M.SAND });
  for (let i = 0; i < 5; i++) body.sph(0.02, 0xc93a2a, { p: [-0.14 + i * 0.07, 1.4, -0.31 - (i % 2) * 0.03], seg: 4 });
  body.cyl(0.1, 0.1, 0.56, 0xe9e6da, { p: [0, 1.47, -0.33], r: [0, 0, PI / 2], seg: 11, ...C }); for (const x of [-0.17, 0.17]) body.cyl(0.107, 0.107, 0.05, strap, { p: [x, 1.47, -0.33], r: [0, 0, PI / 2], seg: 11, ...L });
  body.rod([0.2, 1.35, -0.4], [0.24, 2.2, -0.5], 0.012, dark).cyl(0.03, 0.035, 0.1, dark, { p: [0.2, 1.4, -0.4] }).cyl(0.09, 0.09, 0.05, 0xb8bec4, { p: [-0.1, 1.02, -0.47], r: [PI / 2, 0, 0], gloss: 1 });
  body.sph(0.035, 0xff5533, { p: [0.24, 2.2, -0.5], emis: 2, seg: 6 });
  const head = new Build();
  head.sph(0.27, 0xd99a72, { p: [0, 0.2, 0], s: [1, 1.02, 1], seg: 12, m: M.WAX, gloss: 0.3, top: 0xe6b38e, ao: 0.3 }).sph(0.05, 0xd58f6c, { p: [0, 0.17, 0.27], s: [0.9, 0.8, 1], seg: 7, m: M.WAX, gloss: 0.35 });
  for (const x of [-1, 1]) head.sph(0.06, 0xd4926c, { p: [x * 0.265, 0.19, 0], s: [0.5, 1, 0.8], seg: 7, m: M.WAX }).box(0.05, 0.32, 0.04, strap, { p: [x * 0.255, 0.13, 0.04], r: [0.15, 0, x * 0.12], bev: 0.01, ...L });
  // goggles, moustache of a man who has read the manual
  head.box(0.46, 0.17, 0.17, dark, { p: [0, 0.25, 0.17], bev: 0.06, gloss: 0.4 }).box(0.38, 0.11, 0.05, s.visor, { p: [0, 0.255, 0.25], bev: 0.03, gloss: 1, emis: 0.45, m: M.ICE }).box(0.03, 0.12, 0.06, dark, { p: [0, 0.255, 0.255], bev: 0.01 }).cyl(0.275, 0.275, 0.07, 0x3b3f46, { p: [0, 0.25, 0], seg: 14, open: true, ...C });
  for (const x of [-1, 1]) head.cap(0.035, 0.09, 0x4a3020, { p: [x * 0.065, 0.1, 0.255], r: [0, 0, x * 1.15], m: M.FUR, gloss: 0.1, seg: 6 });
  head.box(0.1, 0.02, 0.03, 0x8a4a3a, { p: [0, 0.045, 0.235], bev: 0.008, m: M.WAX }).rod([0.25, 0.14, 0.06], [0.1, 0.05, 0.27], 0.012, dark).sph(0.026, dark, { p: [0.1, 0.05, 0.28], seg: 5 });
  head.geo(capGeo, s.cap, { p: [0, 0.31, -0.01], r: [-0.06, 0, 0], gloss: 0.72, ao: 0.35 }).cyl(0.37, 0.37, 0.03, 0xd8d2c0, { p: [0, 0.325, -0.01], r: [-0.06, 0, 0], seg: 16, m: M.KNIT });
  head.cyl(0.2, 0.2, 0.012, s.capMark, { p: [0, 0.562, -0.02], r: [-0.06, 0, 0], seg: 20, gloss: 0.6 });
  head.ext(starPts(0.13, 0.06, 5), 0.02, s.cap, { p: [0, 0.568, -0.02], r: [-PI / 2 - 0.06, 0, 0], gloss: 0.6 });
  const leg = (sx: number) => { const l = new Build(M.PLASTIC, 1.2)
    .cap(0.13, 0.2, s.suit, { p: [0, -0.13, 0], ...C }).cap(0.112, 0.16, s.suit, { p: [0, -0.33, 0], ...C })
    .box(0.05, 0.16, 0.18, 0x6d5a41, { p: [0.125 * sx, -0.14, 0], bev: 0.02, ...C })
    .box(0.19, 0.15, 0.09, s.plate, { p: [0, -0.26, 0.105], bev: 0.035, gloss: 0.55 }).box(0.25, 0.03, 0.24, strap, { p: [0, -0.27, 0], bev: 0.01, ...C })
    .cap(0.115, 0.1, dark, { p: [0, -0.5, 0], ...L }).tor(0.115, 0.024, 0x34383f, { p: [0, -0.42, 0], r: [PI / 2, 0, 0], ...L, seg: 10 })
    .sph(0.125, dark, { p: [0.01 * sx, -0.62, 0.12], s: [1, 0.72, 1.5], ...L, seg: 9 }).box(0.25, 0.05, 0.42, 0x4a3a2a, { p: [0.01 * sx, -0.7, 0.07], bev: 0.02, m: M.SAND }); for (let i = 0; i < 3; i++) l.box(0.12, 0.018, 0.02, 0xd8cfae, { p: [0, -0.48 - i * 0.045, 0.115 + i * 0.022], r: [0, 0, i % 2 ? 0.25 : -0.25], bev: 0.005 }); return l; };
  const arm = (sx: number) => new Build(M.PLASTIC, 1.2)
    .sph(0.155, s.plate, { p: [0.03 * sx, 0.03, 0], s: [0.95, 0.85, 1.05], seg: 10, gloss: 0.55, top: pale }).tor(0.13, 0.022, s.plate, { p: [0.03 * sx, -0.045, 0], r: [PI / 2, 0, 0], gloss: 0.5, seg: 10 })
    .cap(0.09, 0.18, s.suit, { p: [0.03 * sx, -0.14, 0.06], r: [-0.5, 0, 0], ...C }).box(0.02, 0.09, 0.09, s.cap, { p: [0.125 * sx, -0.12, 0.05], r: [-0.5, 0, 0], bev: 0.005, ...C })
    .cap(0.08, 0.2, s.suit, { p: [-0.03 * sx, -0.27, 0.25], r: [-1.35, 0, 0], ...C }).cyl(0.092, 0.092, 0.05, dark, { p: [-0.05 * sx, -0.275, 0.36], r: [-1.35, 0, 0], ...L })
    .sph(0.088, 0x3a2f26, { p: [-0.06 * sx, -0.27, 0.45], s: [0.95, 0.85, 1.05], seg: 8, ...L }).cap(0.03, 0.05, 0x3a2f26, { p: [-0.12 * sx, -0.24, 0.48], r: [-1.2, 0, 0], ...L, seg: 6 });
  return { body: body.done(), head: head.done(), legL: leg(-1).done(), legR: leg(1).done(), armL: arm(-1).done(), armR: arm(1).done() };
}
export function starPts(R: number, r: number, n: number): [number, number][] {
  return Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * PI * 2 + PI / 2, k = i % 2 ? r : R; return [Math.cos(a) * k, Math.sin(a) * k]; });
}

/** Weapons are office and household goods. Origin = grip, barrel towards +Z. */
const X90: [number, number, number] = [PI / 2, 0, 0], gm = 0x3a4048, blk = 0x202326;
const screws = (b: Build, l: [number, number, number][]) => { for (const p of l) for (const s of [-1, 1]) b.cyl(0.014, 0.014, 0.012, 0xb8bec4, { p: [p[0] * s, p[1], p[2]], r: [0, 0, PI / 2], seg: 6, gloss: 1 }); return b; };
export const guns: Record<string, () => THREE.BufferGeometry> = {
  rifle: () => { const b = new Build(); b.box(0.1, 0.13, 0.5, 0x46553f, { p: [0, 0.03, 0.08], bev: 0.03, gloss: 0.4 }).box(0.085, 0.1, 0.34, 0x3a4835, { p: [0, 0.045, 0.45], bev: 0.025, gloss: 0.35 }).cyl(0.026, 0.026, 0.5, gm, { p: [0, 0.055, 0.7], r: X90, gloss: 0.8, m: M.METAL }).cyl(0.04, 0.036, 0.11, gm, { p: [0, 0.055, 0.96], r: X90, gloss: 0.7, m: M.METAL }).box(0.075, 0.25, 0.11, blk, { p: [0, -0.15, 0.18], r: [0.22, 0, 0], bev: 0.02 }).box(0.06, 0.16, 0.08, blk, { p: [0, -0.11, -0.08], r: [-0.3, 0, 0], bev: 0.02 }).box(0.075, 0.12, 0.26, 0x6b4a2b, { p: [0, -0.01, -0.3], bev: 0.03, m: M.WOOD }).box(0.08, 0.13, 0.03, blk, { p: [0, -0.01, -0.44], bev: 0.01 }).box(0.045, 0.025, 0.4, gm, { p: [0, 0.105, 0.1], bev: 0.006, m: M.METAL }).box(0.05, 0.06, 0.18, blk, { p: [0, 0.145, 0.1], bev: 0.015 }).box(0.052, 0.035, 0.12, 0xff7a1a, { p: [0, 0.155, 0.1], emis: 0.5, bev: 0.01 }).box(0.015, 0.05, 0.015, blk, { p: [0, 0.11, 0.62], bev: 0.003 }).rod([0.055, 0.05, 0], [0.09, 0.05, 0], 0.014, 0xb8bec4, { gloss: 1 }); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) b.box(0.012, 0.035, 0.03, 0x1a1f18, { p: [s * 0.042, 0.055, 0.34 + i * 0.055], bev: 0.004 }); return screws(b, [[0.05, 0.05, -0.1], [0.05, 0.02, 0.24]]).done(); },
  tacker: () => { const b = new Build(); b.box(0.13, 0.1, 0.72, 0xd63a2f, { p: [0, 0.09, 0.2], r: [-0.06, 0, 0], bev: 0.045, gloss: 0.8 }).box(0.11, 0.06, 0.72, 0xb9bec4, { p: [0, -0.02, 0.2], gloss: 1, bev: 0.012 }).box(0.09, 0.03, 0.7, 0x8a9096, { p: [0, -0.065, 0.21], gloss: 1, bev: 0.008 }).box(0.08, 0.2, 0.1, blk, { p: [0, -0.15, 0], bev: 0.03 }).cyl(0.045, 0.045, 0.15, 0x8a9096, { p: [0, 0.05, -0.12], r: [0, 0, PI / 2], gloss: 1 }).box(0.03, 0.02, 0.3, 0xf6efdc, { p: [0, 0.15, 0.2], r: [-0.06, 0, 0], bev: 0.006 }).box(0.1, 0.09, 0.03, 0x8a9096, { p: [0, -0.02, 0.57], gloss: 1, bev: 0.01 }); return screws(b, [[0.066, 0.09, 0.45]]).done(); },
  shotgun: () => { const b = new Build(); for (const s of [-1, 1]) b.cyl(0.052, 0.052, 0.8, 0x30343a, { p: [s * 0.055, 0.05, 0.46], r: X90, gloss: 0.8, m: M.METAL, seg: 11 }).cyl(0.036, 0.036, 0.02, 0x050505, { p: [s * 0.055, 0.05, 0.862], r: X90 }).cyl(0.02, 0.02, 0.05, 0xc9a24a, { p: [s * 0.05, 0.08, 0.02], r: X90, gloss: 1 }); return screws(b.box(0.03, 0.02, 0.76, 0x4a5058, { p: [0, 0.1, 0.46], bev: 0.005, m: M.METAL }).box(0.17, 0.12, 0.32, 0x8a4f25, { p: [0, 0, 0.32], gloss: 0.5, m: M.WOOD, bev: 0.04 }).box(0.14, 0.14, 0.18, 0xb9bec4, { p: [0, 0.02, 0.02], gloss: 1, bev: 0.03 }).box(0.095, 0.15, 0.4, 0x8a4f25, { p: [0, -0.05, -0.2], r: [0.18, 0, 0], gloss: 0.5, m: M.WOOD, bev: 0.04 }).box(0.1, 0.17, 0.03, 0xa83a2a, { p: [0, -0.09, -0.4], r: [0.18, 0, 0], bev: 0.012 }).tor(0.05, 0.01, gm, { p: [0, -0.07, 0.03], r: [0, PI / 2, 0], seg: 8 }), [[0.07, 0.02, 0.05]]).done(); },
  marksman: () => new Build().box(0.09, 0.13, 0.6, 0xe9e6da, { p: [0, 0.02, 0.08], gloss: 0.7, bev: 0.03 }).cyl(0.03, 0.045, 0.85, 0x2f4a8a, { p: [0, 0.04, 0.78], r: X90, gloss: 0.9 }).cyl(0.047, 0.047, 0.05, 0xd8b24a, { p: [0, 0.04, 0.42], r: X90, gloss: 1 }).cyl(0.036, 0.036, 0.03, 0xd8b24a, { p: [0, 0.04, 0.95], r: X90, gloss: 1 }).cone(0.03, 0.12, 0xd8b24a, { p: [0, 0.04, 1.26], r: X90, gloss: 1 }).rod([0, 0.09, 0.45], [0, 0.085, 0.85], 0.012, 0xd8b24a, { gloss: 1 }).cyl(0.045, 0.045, 0.22, blk, { p: [0, 0.17, 0.1], r: X90, gloss: 0.7 }).cyl(0.06, 0.046, 0.08, blk, { p: [0, 0.17, 0.24], r: X90, gloss: 0.7 }).cyl(0.05, 0.05, 0.02, 0x7ad0ff, { p: [0, 0.17, 0.275], r: X90, gloss: 1, m: M.ICE, emis: 0.4 }).box(0.03, 0.06, 0.05, blk, { p: [0, 0.11, 0.03], bev: 0.008 }).box(0.03, 0.06, 0.05, blk, { p: [0, 0.11, 0.17], bev: 0.008 }).box(0.07, 0.2, 0.1, blk, { p: [0, -0.13, 0.1], bev: 0.025 }).box(0.07, 0.13, 0.22, 0xe9e6da, { p: [0, -0.02, -0.32], bev: 0.03, gloss: 0.7 }).box(0.075, 0.14, 0.03, blk, { p: [0, -0.02, -0.44], bev: 0.01 }).done(),
  beam: () => { const b = new Build(); b.cyl(0.09, 0.075, 0.55, 0xf2c230, { p: [0, 0.03, 0.18], r: X90, gloss: 0.7 }).cyl(0.155, 0.09, 0.14, 0xf2c230, { p: [0, 0.03, 0.51], r: X90, gloss: 0.7, seg: 12 }).tor(0.145, 0.022, blk, { p: [0, 0.03, 0.59], seg: 14, gloss: 0.4 }).cyl(0.125, 0.125, 0.03, 0xaef2ff, { p: [0, 0.03, 0.6], r: X90, emis: 2, seg: 12 }).box(0.08, 0.2, 0.1, blk, { p: [0, -0.12, 0.02], bev: 0.025 }).box(0.05, 0.03, 0.1, 0xd9342b, { p: [0, 0.125, 0.15], bev: 0.012, gloss: 0.7 }).cyl(0.095, 0.095, 0.05, blk, { p: [0, 0.03, -0.1], r: X90 }); for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2; b.box(0.018, 0.018, 0.2, 0xd8a820, { p: [Math.cos(a) * 0.088, 0.03 + Math.sin(a) * 0.088, 0.12], bev: 0.004 }); } return b.done(); },
  mg: () => { const b = new Build(); b.box(0.17, 0.18, 0.56, 0x4a4f56, { p: [0, 0.02, 0.06], gloss: 0.5, bev: 0.035, m: M.METAL }).cyl(0.04, 0.04, 0.85, 0x2a2d31, { p: [0, 0.06, 0.76], r: X90, gloss: 0.8, m: M.METAL }).cyl(0.06, 0.05, 0.1, 0x2a2d31, { p: [0, 0.06, 1.18], r: X90, m: M.METAL, gloss: 0.6 }).box(0.09, 0.12, 0.2, 0x6b4a2b, { p: [0, -0.02, -0.3], m: M.WOOD, bev: 0.03 }).box(0.07, 0.17, 0.09, blk, { p: [0, -0.15, -0.06], bev: 0.02 }).rod([-0.06, 0.12, 0.1], [-0.06, 0.2, 0.2], 0.014, blk).rod([0.06, 0.12, 0.1], [0.06, 0.2, 0.2], 0.014, blk).rod([-0.06, 0.2, 0.2], [0.06, 0.2, 0.2], 0.02, blk); for (let i = 0; i < 5; i++) b.cyl(0.078, 0.078, 0.028, 0x74787e, { p: [0, 0.06, 0.45 + i * 0.062], r: X90, seg: 9, gloss: 1 }); b.cyl(0.2, 0.2, 0.13, 0xc9423a, { p: [0.14, -0.12, 0.12], r: [0, 0, PI / 2], gloss: 0.6, seg: 12 }).cyl(0.13, 0.13, 0.15, 0xf6efdc, { p: [0.14, -0.12, 0.12], r: [0, 0, PI / 2], seg: 12 }); for (let i = 0; i < 5; i++) b.cap(0.018, 0.06, 0xd8b24a, { p: [0.1 - i * 0.025, 0.03 + i * 0.012, 0.17], r: X90, gloss: 1, seg: 5 }); return b.done(); },
  rocket: () => new Build().cyl(0.12, 0.12, 1.1, 0xc62f3b, { p: [0, 0.12, 0.2], r: X90, gloss: 0.5, m: M.PAPER, seg: 12 }).cyl(0.124, 0.124, 0.12, 0xf2c230, { p: [0, 0.12, 0.42], r: X90, gloss: 0.5, seg: 12 }).cyl(0.124, 0.124, 0.12, 0xf2c230, { p: [0, 0.12, 0], r: X90, gloss: 0.5, seg: 12 }).cone(0.15, 0.26, 0x2c6bd1, { p: [0, 0.12, 0.88], r: X90, gloss: 0.6, seg: 12 }).cyl(0.1, 0.1, 0.03, 0x1a1512, { p: [0, 0.12, -0.36], r: X90 }).rod([0.02, 0.14, -0.36], [0.05, 0.2, -0.5], 0.012, 0xd8cfae).box(0.08, 0.22, 0.1, 0x222222, { p: [0, -0.1, 0.05], bev: 0.025 }).box(0.03, 0.1, 0.03, 0x222222, { p: [-0.07, 0.27, 0.25], bev: 0.008 }).tor(0.045, 0.008, 0x222222, { p: [-0.07, 0.34, 0.25], seg: 8 }).ext(starPts(0.07, 0.03, 5), 0.02, 0xf6efdc, { p: [-0.12, 0.13, 0.21], r: [0, -PI / 2, 0] }).done(),
  flame: () => new Build().cyl(0.05, 0.05, 0.9, 0xb9bec4, { p: [0, 0.05, 0.42], r: X90, gloss: 1 }).cyl(0.12, 0.08, 0.22, 0xd28a2e, { p: [0, 0.05, 0.92], r: X90, gloss: 1 }).tor(0.115, 0.016, 0xb87333, { p: [0, 0.05, 1.03], gloss: 1, seg: 12 }).cap(0.13, 0.22, 0x2f6fc2, { p: [0, -0.12, 0.14], gloss: 0.7, seg: 10 }).cyl(0.05, 0.06, 0.08, 0xc9a24a, { p: [0, 0.03, 0.14], gloss: 1 }).cyl(0.07, 0.07, 0.03, 0xd9342b, { p: [0.09, 0.05, 0.2], r: [0, 0, PI / 2], gloss: 0.6 }).box(0.06, 0.17, 0.08, blk, { p: [0, -0.07, -0.08], bev: 0.02 }).rod([0, -0.02, 0.2], [0, 0.0, 0.5], 0.016, 0xb87333, { gloss: 1 }).sph(0.05, 0xffa030, { p: [0, 0.05, 1.05], emis: 3, seg: 6 }).done(),
};

// ---------------------------------------------------------------- insects
function leg(b: Build, side: number, z: number, hip: number, reach: number, lift: number, th: number, col: number, ph: number, back = 0) {
  const off = Math.abs(side) * 0.12; side = Math.sign(side);
  const pv: [number, number, number] = [side * off, hip, z];
  const knee: [number, number, number] = [side * (off + reach * 0.5), hip + lift, z + back * 0.4];
  const foot: [number, number, number] = [side * (off + reach), 0.02, z + back];
  const o = { anim: A.LEG, phase: ph + (side > 0 ? PI : 0), pivot: pv, gloss: 0.7 };
  b.rod(pv, knee, th, col, { ...o, r2: th * 0.8, seg: 5 }); b.rod(knee, foot, th * 0.8, col, { ...o, r2: th * 0.35, seg: 5 });
}
/** bristles on a round body part */
function hairs(b: Build, n: number, p: [number, number, number], r: [number, number, number], L: number, col: number, up = -0.1) { for (let i = 0; i < n; i++) { const a = i * 2.39996, y = up + (1 - up) * ((i + 0.5) / n), s = Math.sqrt(1 - y * y), d = [Math.cos(a) * s, y, Math.sin(a) * s], q: [number, number, number] = [p[0] + d[0] * r[0] * 0.97, p[1] + d[1] * r[1] * 0.97, p[2] + d[2] * r[2] * 0.97]; b.rod(q, [q[0] + d[0] * L, q[1] + d[1] * L, q[2] + d[2] * L - L * 0.4], L * 0.06, col, { seg: 3, r2: 0.001, ao: 0 }); } }
function eyes(b: Build, x: number, y: number, z: number, r: number, col = 0x15110f, emis = 0) {
  for (const s of [-1, 1]) b.sph(r, col, { p: [s * x, y, z], gloss: 1, emis, seg: 8 });
}

function ant(main: number, dark: number, hot = false) {
  const b = new Build(M.CHITIN, 1.1);
  b.sph(0.34, main, { p: [0, 0.48, -0.55], s: [0.95, 0.88, 1.25], gloss: 0.85, seg: 12, top: hot ? 0xff7a1f : undefined, emis: hot ? 0.35 : 0 });
  for (const [z, q] of [[-0.42, 0.315], [-0.6, 0.325], [-0.78, 0.26]]) b.tor(q, 0.018, dark, { p: [0, 0.48, z], s: [0.95, 0.88, 1], seg: 12, gloss: 0.6 }); hairs(b, 16, [0, 0.48, -0.55], [0.32, 0.3, 0.42], 0.11, dark); b.sph(0.09, dark, { p: [0, 0.5, -0.2], s: [0.7, 1.3, 0.7], seg: 6 });
  b.sph(0.14, dark, { p: [0, 0.46, -0.1], gloss: 0.7 });
  b.sph(0.22, main, { p: [0, 0.5, 0.18], s: [0.85, 0.85, 1.2], gloss: 0.8 });
  b.sph(0.27, main, { p: [0, 0.56, 0.62], s: [1.08, 0.86, 0.95], gloss: 0.85, seg: 12, anim: A.BOB });
  eyes(b, 0.21, 0.64, 0.7, 0.085); for (const s of [-1, 1]) b.sph(0.022, 0xffffff, { p: [s * 0.24, 0.7, 0.75], seg: 4, emis: 0.5, ao: 0 }); b.box(0.2, 0.06, 0.1, dark, { p: [0, 0.44, 0.86], bev: 0.025 }); hairs(b, 9, [0, 0.52, 0.2], [0.19, 0.18, 0.26], 0.08, dark);
  for (const s of [-1, 1]) {
    b.rod([s * 0.1, 0.7, 0.78], [s * 0.3, 0.98, 1.0], 0.022, dark); b.rod([s * 0.3, 0.98, 1.0], [s * 0.36, 0.86, 1.3], 0.018, dark);
    b.cone(0.07, 0.34, dark, { p: [s * 0.13, 0.46, 0.98], r: [PI / 2, 0, s * 0.5], anim: A.JAW, phase: s, pivot: [s * 0.14, 0.46, 0.8], gloss: 1 });
  }
  [[0.34, 0.45], [0.14, 0], [-0.06, -0.5]].forEach(([z, bk], i) => { for (const s of [-1, 1]) leg(b, s, z, 0.44, 0.62, 0.22, 0.045, dark, i * PI, bk); });
  return b.done();
}
function stinkbug() {
  const b = new Build(M.CHITIN, 1.1), g = 0x5e8f2f, d = 0x36541c;
  b.ext([[0, -0.95], [0.5, -0.65], [0.72, 0.05], [0.8, 0.42], [0.42, 0.62], [0.2, 0.8], [-0.2, 0.8], [-0.42, 0.62], [-0.8, 0.42], [-0.72, 0.05], [-0.5, -0.65]], 0.34, g, { p: [0, 0.52, 0], r: [PI / 2, 0, 0], bev: 0.1, gloss: 0.7, top: 0x86bb3a });
  b.ext([[0, -0.55], [0.36, 0.3], [-0.36, 0.3]], 0.1, d, { p: [0, 0.72, 0.02], r: [PI / 2, 0, 0], bev: 0.03, gloss: 0.8 });
  b.box(0.36, 0.22, 0.3, d, { p: [0, 0.52, 0.86], gloss: 0.7 }); eyes(b, 0.2, 0.58, 0.9, 0.07, 0xc22a1a); for (const s of [-1, 1]) { b.rod([s * 0.02, 0.76, -0.5], [s * 0.4, 0.73, 0.35], 0.018, d); for (let i = 0; i < 6; i++) b.box(0.07, 0.05, 0.1, i % 2 ? 0xd8c86a : d, { p: [s * (0.44 + Math.sin(i * 0.75) * 0.26), 0.58, -0.68 + i * 0.2], bev: 0.015 }); } b.sph(0.1, 0xa6d458, { p: [0, 0.77, 0.24], s: [1.4, 0.5, 1], seg: 6 });
  for (const s of [-1, 1]) { b.sph(0.13, 0xd7f24a, { p: [s * 0.36, 0.72, -0.35], emis: 1.1, seg: 8, anim: A.BOB, phase: s }); b.rod([s * 0.1, 0.6, 1.0], [s * 0.42, 0.72, 1.3], 0.02, d); }
  b.sph(0.17, 0xd7f24a, { p: [0, 0.62, -0.78], emis: 1.1, seg: 8 });
  [[0.5, 0.4], [0.1, 0], [-0.3, -0.45]].forEach(([z, bk], i) => { for (const s of [-1, 1]) leg(b, s, z, 0.42, 0.92, 0.12, 0.05, d, i * PI, bk); });
  return b.done();
}
function spider() {
  const b = new Build(M.FUR, 1.1), m = 0x4a3f3a, l = 0xcab9a0;
  b.sph(0.4, m, { p: [0, 0.6, -0.55], s: [1, 0.85, 1.15], gloss: 0.25, seg: 12 });
  b.box(0.12, 0.05, 0.6, l, { p: [0, 0.95, -0.55], r: [0.05, 0, 0] }); b.box(0.44, 0.05, 0.12, l, { p: [0, 0.93, -0.45] });
  b.box(0.62, 0.42, 0.6, m, { p: [0, 0.6, 0.1], bev: 0.14, gloss: 0.25 });
  for (const s of [-1, 1]) {
    b.sph(0.15, 0x0a1a1a, { p: [s * 0.14, 0.7, 0.42], gloss: 1, seg: 10 }); b.sph(0.045, 0x7cf7e0, { p: [s * 0.12, 0.75, 0.54], emis: 2, seg: 6 });
    b.sph(0.08, 0x0a1a1a, { p: [s * 0.32, 0.78, 0.3], gloss: 1, seg: 8 });
    b.cap(0.08, 0.14, 0x59c7a8, { p: [s * 0.1, 0.4, 0.45], gloss: 0.9, emis: 0.3 });
  }
  [[0.42, 0.65], [0.2, 0.2], [-0.02, -0.3], [-0.2, -0.75]].forEach(([z, bk], i) => { for (const s of [-1, 1]) leg(b, s, z, 0.5, 0.95, 0.42, 0.065, i % 2 ? m : 0x6b5b50, i * PI, bk); });
  return b.done();
}
function wasp() {
  const b = new Build(M.CHITIN, 1.1), y = 0xf5b81c, k = 0x1c1712;
  for (let i = 0; i < 5; i++) b.sph(0.3 - i * 0.045, i % 2 ? k : y, { p: [0, -i * 0.07, -0.35 - i * 0.19], s: [1, 1, 0.62], gloss: 0.8, seg: 10 });
  b.cone(0.05, 0.36, k, { p: [0, -0.4, -1.32], r: [-PI / 2 - 0.35, 0, 0], gloss: 1 });
  b.sph(0.27, k, { p: [0, 0.05, 0.08], gloss: 0.5 }); b.sph(0.22, y, { p: [0, 0.05, 0.45], gloss: 0.7, s: [1.1, 1, 0.8] });
  eyes(b, 0.17, 0.12, 0.5, 0.13, 0x5a1010); hairs(b, 26, [0, 0.05, 0.08], [0.27, 0.27, 0.27], 0.1, 0xc99a30, -0.5); b.box(0.12, 0.08, 0.05, 0xf6d860, { p: [0, 0.0, 0.63], bev: 0.02 });
  for (const s of [-1, 1]) {
    b.geo(wingGeo, 0xdfeaf2, { p: [s * 0.1, 0.27, 0.02], s: [s * 1.15, 1, 1], anim: A.FLAP, pivot: [0, 0.27, 0.02], gloss: 1, emis: 0.15, ao: 0 });
    b.rod([s * 0.08, 0.2, 0.6], [s * 0.2, 0.42, 0.9], 0.018, k);
    for (const z of [0.15, 0, -0.15]) b.rod([s * 0.12, -0.12, z], [s * 0.26, -0.5, z - 0.2], 0.022, y);
  }
  return b.done();
}
const wingGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.5, 0.35, 1.05, 0.1); s.quadraticCurveTo(1.1, -0.2, 0.6, -0.32); s.quadraticCurveTo(0.2, -0.3, 0, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.015, bevelEnabled: false, curveSegments: 5 }); g.rotateX(PI / 2); return g; })();
function dungbeetle() {
  const b = new Build(M.CHITIN, 1.1), m = 0x2b3a5c, d = 0x141a28;
  b.sph(0.62, m, { p: [0, 0.6, -0.2], s: [1.05, 0.85, 1.2], gloss: 0.95, seg: 14, top: 0x4a6ca8 });
  b.rod([0, 1.1, 0.35], [0, 1.02, -0.8], 0.02, d); for (const s of [-1, 1]) for (const x of [0.18, 0.36, 0.5]) for (let i = 0; i < 4; i++) { const z = 0.3 - i * 0.28, y = (q: number) => 0.6 + 0.535 * Math.sqrt(Math.max(0, 1 - (x / 0.65) ** 2 - ((q + 0.2) / 0.745) ** 2)); b.rod([s * x, y(z), z], [s * x, y(z - 0.28), z - 0.28], 0.013, d, { seg: 4 }); }
  b.sph(0.48, d, { p: [0, 0.6, 0.55], s: [1.1, 0.8, 0.7], gloss: 0.9 });
  b.ext([[-0.42, 0], [-0.3, 0.3], [-0.12, 0.22], [0, 0.36], [0.12, 0.22], [0.3, 0.3], [0.42, 0]], 0.14, d, { p: [0, 0.45, 0.85], r: [PI / 2, 0, 0], gloss: 0.9 });
  eyes(b, 0.26, 0.66, 0.88, 0.06, 0xffb347, 0.6);
  [[0.4, 0.4], [0, 0], [-0.4, -0.45]].forEach(([z, bk], i) => { for (const s of [-1, 1]) leg(b, s * 1.4, z, 0.45, 0.62, 0.2, 0.075, d, i * PI, bk); });
  return b.done();
}
export function dungBall() {
  const b = new Build(M.SAND, 1.1); b.sph(1, 0x6b4a2a, { seg: 14, gloss: 0.15, ao: 0.1 });
  const r = rnd(5); for (let i = 0; i < 26; i++) { const a = r() * 7, c = r() * 2 - 1, s = Math.sqrt(1 - c * c); b.sph(0.14 + r() * 0.14, r() < 0.3 ? 0x8a6a3c : 0x553a1f, { p: [Math.cos(a) * s * 0.93, c * 0.93, Math.sin(a) * s * 0.93], seg: 6, ao: 0, gloss: 0.1 }); }
  b.rod([0.6, 0.6, 0.3], [1.0, 0.9, 0.6], 0.03, 0xc7b06a); b.rod([-0.7, 0.3, -0.4], [-1.1, 0.5, -0.7], 0.03, 0xc7b06a);
  return b.done();
}
function stagbeetle() {
  const b = new Build(M.CHITIN, 1.1), m = 0x5a1d17, d = 0x241010;
  b.sph(0.95, m, { p: [0, 0.95, -0.75], s: [1, 0.72, 1.4], gloss: 0.98, seg: 16, top: 0x9c3a24 });
  for (let i = 0; i < 8; i++) { const Y = (x: number, z: number) => 0.95 + 0.692 * Math.sqrt(Math.max(0, 1 - (x / 0.95) ** 2 - ((z + 0.75) / 1.33) ** 2)), z = 0.45 - i * 0.3; for (const x of [0, 0.3, -0.3, 0.6, -0.6]) b.rod([x, Y(x, z), z], [x, Y(x, z - 0.3), z - 0.3], x ? 0.018 : 0.032, d, { seg: 4 }); } hairs(b, 20, [0, 0.95, 0.62], [0.8, 0.36, 0.36], 0.18, 0xb07a3a, 0.2);
  b.box(1.75, 0.75, 0.75, d, { p: [0, 0.95, 0.62], bev: 0.24, gloss: 0.95 });
  b.box(1.45, 0.62, 0.62, d, { p: [0, 0.9, 1.2], bev: 0.2, gloss: 0.95 });
  eyes(b, 0.66, 1.05, 1.36, 0.12, 0xffa02a, 1);
  for (const s of [-1, 1]) {
    const o = { anim: A.JAW, phase: -s, pivot: [s * 0.4, 0.9, 1.4] as [number, number, number], gloss: 0.95, seg: 7 };
    b.rod([s * 0.4, 0.9, 1.4], [s * 0.95, 1.05, 2.1], 0.17, m, o); b.rod([s * 0.95, 1.05, 2.1], [s * 0.85, 1.15, 2.85], 0.13, m, o); b.rod([s * 0.85, 1.15, 2.85], [s * 0.28, 1.12, 3.2], 0.1, m, { ...o, r2: 0.03 });
    b.rod([s * 0.92, 1.05, 2.3], [s * 0.45, 1.05, 2.45], 0.09, m, { ...o, r2: 0.02 });
  }
  [[0.7, 0.8], [0, 0], [-0.8, -0.9]].forEach(([z, bk], i) => { for (const s of [-1, 1]) leg(b, s * 5, z, 0.7, 1.1, 0.45, 0.13, d, i * PI, bk); });
  return b.done();
}
function mole() {
  const b = new Build(M.FUR, 1.1), f = 0x37312f, pk = 0xe59a8e;
  b.sph(1.6, f, { p: [0, 1.5, -0.7], s: [1.05, 0.95, 1.5], gloss: 0.12, seg: 16, top: 0x4c4441 });
  b.sph(1.15, f, { p: [0, 1.55, 1.3], s: [1, 0.92, 1.25], gloss: 0.12, seg: 14, top: 0x4c4441, anim: A.BOB });
  b.cone(0.62, 1.2, pk, { p: [0, 1.45, 2.95], r: [PI / 2, 0, 0], gloss: 0.6, anim: A.BOB, seg: 12 }); b.sph(0.3, 0xff7f7f, { p: [0, 1.45, 3.5], gloss: 1, anim: A.BOB });
  hairs(b, 30, [0, 1.5, -0.7], [1.6, 1.45, 2.3], 0.3, 0x5a514c, 0.0);
  // construction helmet: he takes this job seriously
  b.dome(0.95, 0xf5c01c, { p: [0, 2.2, 1.0], gloss: 0.95, seg: 16, anim: A.BOB }); b.cyl(1.12, 1.12, 0.08, 0xf5c01c, { p: [0, 2.22, 1.1], gloss: 0.95, seg: 18, anim: A.BOB }); b.cyl(0.18, 0.18, 0.16, 0xfff6cc, { p: [0, 2.7, 1.72], r: [PI / 2 - 0.4, 0, 0], emis: 2.5, anim: A.BOB });
  b.box(0.8, 0.25, 0.25, 0xf2ead8, { p: [0, 0.95, 2.55], anim: A.BOB }); eyes(b, 0.42, 1.95, 2.2, 0.08);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.rod([s * 0.5, 1.4, 2.8], [s * 1.5, 1.3 + i * 0.25, 3.0], 0.015, 0xd8cfc0);
    const pv: [number, number, number] = [s * 1.3, 1.1, 1.0], o = { anim: A.SWING, phase: s > 0 ? 0 : PI, pivot: pv, gloss: 0.5 };
    b.cap(0.42, 0.5, f, { ...o, p: [s * 1.6, 0.85, 1.2], r: [0, 0, s * 0.7] }); b.box(1.0, 0.3, 0.95, pk, { ...o, p: [s * 1.95, 0.3, 1.6], bev: 0.14 });
    for (let i = 0; i < 4; i++) b.cone(0.11, 0.6, 0xf2ead8, { ...o, p: [s * (1.6 + i * 0.25), 0.25, 2.3], r: [PI / 2, 0, 0], gloss: 0.9 });
    b.cap(0.35, 0.3, f, { p: [s * 1.3, 0.5, -1.6], anim: A.SWING, phase: s > 0 ? PI : 0, pivot: [s * 1.2, 0.9, -1.6] }); b.box(0.6, 0.2, 0.9, pk, { p: [s * 1.35, 0.12, -1.3], anim: A.SWING, phase: s > 0 ? PI : 0, pivot: [s * 1.2, 0.9, -1.6] });
  }
  b.rod([0, 1.2, -2.9], [0, 0.9, -4.0], 0.14, pk, { r2: 0.05 });
  return b.done();
}

// ---------------------------------------------------------------- appliances
const steel = 0xc3c9cf, black = 0x1e2024, led = 0xff2a2a;
function mouse() {
  const b = new Build();
  b.sph(0.5, 0xd9603f, { p: [0, 0.2, 0], s: [0.85, 0.75, 1.25], gloss: 0.9, seg: 14 });
  b.box(0.8, 0.16, 1.16, 0x3a3d42, { p: [0, 0.13, 0], bev: 0.07 });
  b.box(0.02, 0.05, 0.6, black, { p: [0, 0.55, 0.3], r: [0.25, 0, 0] }); b.cyl(0.11, 0.11, 0.09, led, { p: [0, 0.52, 0.3], r: [0, 0, PI / 2], emis: 1.8, anim: A.SPIN_X });
  b.box(0.68, 0.05, 0.1, led, { p: [0, 0.1, 0.57], emis: 2 }); for (const s of [-1, 1]) b.rod([s * 0.02, 0.565, 0.05], [s * 0.34, 0.33, 0.02], 0.008, black).box(0.03, 0.09, 0.26, 0x4a4e55, { p: [s * 0.425, 0.24, 0.1], bev: 0.012 }); b.cyl(0.05, 0.05, 0.02, 0xf6efdc, { p: [0, 0.565, -0.25], r: [-0.2, 0, 0], seg: 7 });
  b.rod([0, 0.3, -0.6], [0.1, 0.55, -1.0], 0.035, black, { anim: A.WAG, pivot: [0, 0.3, -0.6] }); b.rod([0.1, 0.55, -1.0], [-0.12, 0.75, -1.4], 0.03, black, { anim: A.WAG, pivot: [0, 0.3, -0.6] }); b.box(0.13, 0.08, 0.2, steel, { p: [-0.14, 0.78, -1.5], anim: A.WAG, pivot: [0, 0.3, -0.6], gloss: 1 });
  for (const s of [-1, 1]) for (const z of [-0.35, 0.35]) b.cyl(0.14, 0.14, 0.1, black, { p: [s * 0.4, 0.14, z], r: [0, 0, PI / 2], anim: A.SPIN_X, seg: 8 });
  return b.done();
}
function stapler() {
  const b = new Build(), m = 0x2f5fa8;
  const pv: [number, number, number] = [0, 0.95, -0.6];
  b.box(0.42, 0.16, 1.6, black, { p: [0, 0.72, 0.1], bev: 0.05, gloss: 0.6 }); b.box(0.36, 0.1, 1.45, steel, { p: [0, 0.86, 0.12], gloss: 1 });
  b.box(0.48, 0.34, 1.65, m, { p: [0, 1.16, 0.12], r: [-0.16, 0, 0], bev: 0.13, gloss: 0.95, pivot: pv }); b.box(0.5, 0.36, 0.3, black, { p: [0, 1.0, -0.62], bev: 0.08 });
  for (const s of [-1, 1]) { b.sph(0.1, 0xffffff, { p: [s * 0.17, 1.42, 0.7], gloss: 1, seg: 8 }); b.sph(0.055, led, { p: [s * 0.17, 1.44, 0.78], emis: 2, seg: 6 }); b.box(0.2, 0.05, 0.06, black, { p: [s * 0.17, 1.54, 0.74], r: [0, 0, s * 0.45] }); }
  b.box(0.2, 0.07, 0.12, 0xff9a2a, { p: [0, 0.9, 0.93], emis: 1.2 });
  for (const s of [-1, 1]) for (const z of [-0.3, 0.3]) { const pp: [number, number, number] = [s * 0.2, 0.66, z], o = { anim: A.SWING, phase: s * z > 0 ? 0 : PI, pivot: pp, gloss: 0.9 }; b.rod(pp, [s * 0.36, 0.34, z * 1.3], 0.05, steel, o); b.rod([s * 0.36, 0.34, z * 1.3], [s * 0.36, 0.02, z * 1.5], 0.045, steel, o); b.box(0.16, 0.07, 0.24, black, { p: [s * 0.36, 0.04, z * 1.5 + 0.03], ...o }); }
  return b.done();
}
function alarmclock() {
  const b = new Build(), r = 0xd9342b;
  b.cyl(0.6, 0.6, 0.42, r, { p: [0, 0.95, 0], r: [PI / 2, 0, 0], seg: 20, gloss: 0.95, ao: 0 }); b.cyl(0.52, 0.52, 0.44, 0xfaf6e8, { p: [0, 0.95, 0.01], r: [PI / 2, 0, 0], seg: 20, gloss: 0.4, ao: 0, emis: 0.25 });
  b.box(0.05, 0.36, 0.03, black, { p: [0, 1.1, 0.24] }); b.box(0.26, 0.05, 0.03, black, { p: [0.11, 0.95, 0.24] });
  for (let i = 0; i < 12; i += 3) b.box(0.05, 0.09, 0.02, black, { p: [Math.sin(i / 6 * PI) * 0.44, 0.95 + Math.cos(i / 6 * PI) * 0.44, 0.235], r: [0, 0, -i / 6 * PI] });
  for (const s of [-1, 1]) { b.dome(0.26, 0xe5b53a, { p: [s * 0.36, 1.5, 0], r: [0, 0, -s * 0.5], gloss: 1 }); b.rod([s * 0.3, 0.45, 0], [s * 0.42, 0.02, 0], 0.06, 0xe5b53a, { anim: A.SWING, phase: s > 0 ? 0 : PI, pivot: [s * 0.3, 0.45, 0], gloss: 1 }); b.box(0.2, 0.08, 0.34, black, { p: [s * 0.43, 0.04, 0.06], anim: A.SWING, phase: s > 0 ? 0 : PI, pivot: [s * 0.3, 0.45, 0] }); b.box(0.24, 0.05, 0.04, black, { p: [s * 0.22, 1.22, 0.25], r: [0, 0, -s * 0.5] }); }
  b.rod([0, 1.5, 0], [0, 1.78, 0], 0.03, black, { anim: A.WAG }); b.sph(0.09, 0xe5b53a, { p: [0, 1.8, 0], gloss: 1, anim: A.WAG, pivot: [0, 1.5, 0] });
  return b.done();
}
function drone() {
  const b = new Build();
  b.box(0.62, 0.26, 0.72, 0xf2f2ee, { bev: 0.1, gloss: 0.9 }); b.box(0.4, 0.12, 0.2, black, { p: [0, 0.02, 0.36] }); b.sph(0.09, led, { p: [0, 0, 0.46], emis: 2.5, seg: 8 });
  b.cyl(0.04, 0.05, 0.4, black, { p: [0, -0.2, 0.3], r: [PI / 2, 0, 0] });
  for (const s of [-1, 1]) for (const z of [-1, 1]) { b.rod([s * 0.25, 0.05, z * 0.3], [s * 0.72, 0.14, z * 0.72], 0.045, 0xff7a1a, { gloss: 0.8 }); b.cyl(0.07, 0.08, 0.16, black, { p: [s * 0.72, 0.18, z * 0.72] }); b.box(0.78, 0.015, 0.09, 0x444a50, { p: [s * 0.72, 0.28, z * 0.72], anim: A.SPIN_Y, phase: z + s * 2, pivot: [s * 0.72, 0.28, z * 0.72] }); b.tor(0.42, 0.025, 0xff7a1a, { p: [s * 0.72, 0.24, z * 0.72], r: [PI / 2, 0, 0], seg: 12, gloss: 0.8 }); }
  return b.done();
}
function razor() {
  const b = new Build(), m = 0x30343b;
  b.box(1.15, 0.8, 2.2, m, { p: [0, 0.8, -0.35], bev: 0.3, gloss: 0.85 }); b.box(0.7, 0.12, 1.3, 0x22d3b8, { p: [0, 1.2, -0.4], bev: 0.05, gloss: 0.8 }); b.box(0.3, 0.1, 0.4, 0x0b0d10, { p: [0, 1.27, -0.2], gloss: 1 }); b.box(0.12, 0.04, 0.25, 0x7dffea, { p: [0, 1.32, -0.2], emis: 2 });
  b.box(1.6, 0.55, 0.65, steel, { p: [0, 0.75, 1.0], bev: 0.12, gloss: 1 });
  for (const x of [-0.5, 0, 0.5]) { b.cyl(0.29, 0.29, 0.12, steel, { p: [x, 0.75, 1.36], r: [PI / 2, 0, 0], seg: 12, gloss: 1 }); for (let i = 0; i < 3; i++) b.box(0.5, 0.06, 0.05, black, { p: [x, 0.75, 1.44], r: [0, 0, i * PI / 3], anim: A.SPIN_Z, pivot: [x, 0.75, 1.44] }); }
  eyes(b, 0.4, 1.12, 0.92, 0.1, led, 2);
  for (const s of [-1, 1]) for (const z of [-1.0, -0.2, 0.55]) b.cyl(0.34, 0.34, 0.24, black, { p: [s * 0.65, 0.34, z], r: [0, 0, PI / 2], anim: A.SPIN_X, seg: 10, gloss: 0.3 });
  return b.done();
}
function toaster() {
  const b = new Build();
  b.box(2.5, 1.7, 1.5, steel, { p: [0, 1.7, 0], bev: 0.36, gloss: 1 }); b.box(2.55, 0.3, 1.55, 0xc23a30, { p: [0, 1.0, 0], bev: 0.12, gloss: 0.8 });
  for (const z of [-0.28, 0.28]) { b.box(1.9, 0.06, 0.24, 0xff6a1a, { p: [0, 2.54, z], emis: 2.4 }); b.box(1.6, 0.6, 0.16, 0xb87333, { p: [0, 2.55, z], bev: 0.06, gloss: 0.2, top: 0x6a3a18, anim: A.BOB, phase: z * 6 }); }
  for (let i = 0; i < 4; i++) b.box(2.52, 0.03, 1.2, 0x8a9096, { p: [0, 1.3 + i * 0.07, 0], bev: 0.008, gloss: 1 }); for (const s of [-1, 1]) for (const z of [-0.5, 0.5]) b.cyl(0.05, 0.05, 0.04, 0x8a9096, { p: [s * 1.26, 2.05, z], r: [0, 0, PI / 2], gloss: 1, seg: 7 }); b.cyl(0.16, 0.16, 0.1, black, { p: [0.9, 1.35, 0.76], r: [PI / 2, 0, 0], gloss: 0.5 }).box(0.03, 0.14, 0.04, 0xf6efdc, { p: [0.9, 1.4, 0.82], bev: 0.006 });
  b.box(1.5, 0.5, 0.06, black, { p: [0, 1.75, 0.76] }); for (const s of [-1, 1]) { b.box(0.42, 0.16, 0.06, 0xff3a1a, { p: [s * 0.38, 1.82, 0.79], r: [0, 0, s * 0.3], emis: 2.6 }); b.box(0.3, 0.2, 0.14, black, { p: [s * 1.32, 1.8, 0.2], gloss: 0.7 }); }
  b.box(0.9, 0.08, 0.05, 0xff3a1a, { p: [0, 1.62, 0.79], emis: 1.8 });
  for (const s of [-1, 1]) for (const z of [-0.45, 0.45]) { const pv: [number, number, number] = [s * 0.9, 0.95, z], o = { anim: A.SWING, phase: s * z > 0 ? 0 : PI, pivot: pv, gloss: 0.7 }; b.rod(pv, [s * 1.25, 0.6, z * 1.5], 0.13, black, o); b.rod([s * 1.25, 0.6, z * 1.5], [s * 1.2, 0.05, z * 1.7], 0.11, black, o); b.box(0.42, 0.14, 0.55, black, { p: [s * 1.2, 0.07, z * 1.7 + 0.06], ...o }); }
  b.rod([0, 1.2, -0.75], [0.2, 0.8, -1.5], 0.06, black, { anim: A.WAG, pivot: [0, 1.2, -0.75] }); b.box(0.24, 0.2, 0.3, black, { p: [0.25, 0.75, -1.65], anim: A.WAG, pivot: [0, 1.2, -0.75] });
  return b.done();
}
function vacuum() {
  const b = new Build();
  b.cyl(2.9, 3.0, 0.95, 0x26292e, { p: [0, 0.75, 0], seg: 32, gloss: 0.8 }); b.cyl(2.7, 2.86, 0.18, 0xeeeeea, { p: [0, 1.3, 0], seg: 32, gloss: 0.95 }); b.cyl(0.85, 0.95, 0.55, 0x26292e, { p: [0, 1.6, -0.5], seg: 18, gloss: 0.9 }); b.cyl(0.87, 0.87, 0.12, led, { p: [0, 1.68, -0.5], seg: 18, emis: 2.2 });
  b.tor(2.92, 0.09, led, { p: [0, 0.85, 0], r: [PI / 2, 0, 0], seg: 32, emis: 1.2 });
  b.box(3.4, 0.5, 0.35, black, { p: [0, 0.6, 2.65], bev: 0.1 }); for (const s of [-1, 1]) { b.box(0.7, 0.2, 0.1, led, { p: [s * 0.8, 1.05, 2.86], r: [0, 0, s * 0.35], emis: 2.6 }); for (let i = 0; i < 4; i++) b.box(1.9, 0.07, 0.12, 0xd8d8d0, { p: [s * 2.1, 0.12, 2.1], r: [0, i * PI / 4, 0], anim: A.SPIN_Y, pivot: [s * 2.1, 0.12, 2.1] }); b.cyl(0.65, 0.65, 0.3, black, { p: [s * 2.5, 0.6, -0.2], r: [0, 0, PI / 2], anim: A.SPIN_X, seg: 12 }); }
  for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; b.box(0.09, 0.3, 0.05, 0x15171b, { p: [Math.sin(a) * 2.98, 0.62, Math.cos(a) * 2.98], r: [0, a, 0], bev: 0.01 }); } b.tor(1.6, 0.025, 0xb8b8b2, { p: [0, 1.395, 0], r: [PI / 2, 0, 0], seg: 30 }); for (let i = 0; i < 7; i++) b.box(0.05, 0.03, 0.7, 0x9a9a94, { p: [-0.6 + i * 0.2, 1.4, -1.9], bev: 0.008 });
  b.box(0.7, 0.05, 0.25, 0x3ad46a, { p: [0, 1.4, 1.3], emis: 1.4 }); b.cyl(0.25, 0.25, 0.05, 0x3a8ad4, { p: [0.8, 1.41, 1.2], emis: 1 }); b.cyl(0.25, 0.25, 0.05, 0xf2c230, { p: [-0.8, 1.41, 1.2], emis: 1 });
  return b.done();
}

// ---------------------------------------------------------------- garden gnomes
function gnomeBody(b: Build, coat: number, hat: number, pants = 0x3a4a6a) {
  for (const s of [-1, 1]) { const pv: [number, number, number] = [s * 0.17, 0.42, 0]; b.cap(0.14, 0.2, pants, { p: [s * 0.17, 0.32, 0], anim: A.SWING, phase: s > 0 ? 0 : PI, pivot: pv, gloss: 0.9 }); b.box(0.26, 0.17, 0.44, 0x3b2314, { p: [s * 0.18, 0.09, 0.07], bev: 0.07, anim: A.SWING, phase: s > 0 ? 0 : PI, pivot: pv, gloss: 0.95 }); }
  b.lathe([[0, 0.36], [0.4, 0.4], [0.44, 0.62], [0.36, 0.95], [0.2, 1.12], [0, 1.14]], coat, { gloss: 0.95 }); b.cyl(0.445, 0.445, 0.1, 0x2a1a10, { p: [0, 0.6, 0], seg: 14, gloss: 0.9 }); b.box(0.16, 0.13, 0.05, 0xf0c23a, { p: [0, 0.6, 0.44], gloss: 1 });
  b.sph(0.27, 0xf0b08e, { p: [0, 1.25, 0.02], gloss: 0.95, seg: 12 }); b.sph(0.085, 0xe88466, { p: [0, 1.24, 0.29], gloss: 1, seg: 8 });
  b.lathe([[0, 0.72], [0.16, 0.8], [0.27, 1.0], [0.26, 1.2], [0, 1.24]], 0xf6f3ea, { p: [0, 0, 0.1], gloss: 0.8, s: [1, 1, 0.8] });
  for (let i = -3; i <= 3; i++) b.rod([i * 0.055, 1.17, 0.29 - Math.abs(i) * 0.018], [i * 0.022, 0.8, 0.2], 0.026, i % 2 ? 0xe4dfd0 : 0xfffdf4, { r2: 0.008, seg: 5, gloss: 0.6 }); for (const s of [-1, 1]) b.cap(0.035, 0.1, 0xfffdf4, { p: [s * 0.08, 1.185, 0.29], r: [0, 0, s * 1.15], seg: 6, gloss: 0.6 }).sph(0.055, 0xe07a5c, { p: [s * 0.16, 1.22, 0.2], s: [1, 0.8, 0.6], seg: 6, gloss: 0.8 }).sph(0.055, 0xeaa683, { p: [s * 0.265, 1.26, 0.02], s: [0.5, 1, 0.8], seg: 6 }); for (const y of [0.72, 0.8]) b.sph(0.028, 0xf0c23a, { p: [0.0, y, 0.415 - (y - 0.72) * 0.35], seg: 5, gloss: 1 }); eyes(b, 0.11, 1.33, 0.24, 0.035, 0xff2510, 1.6); for (const s of [-1, 1]) b.box(0.13, 0.04, 0.05, 0xf6f3ea, { p: [s * 0.12, 1.4, 0.24], r: [0, 0, s * 0.35] });
  b.lathe([[0.31, 1.36], [0.3, 1.44], [0.25, 1.56], [0.26, 1.6], [0.18, 1.8], [0.185, 1.83], [0.1, 2.02], [0.05, 2.13], [0, 2.18]], hat, { gloss: 0.98 }); b.tor(0.29, 0.045, hat, { p: [0, 1.38, 0], r: [PI / 2, 0, 0], gloss: 0.98 });
}
function gnomeArms(b: Build, coat: number, up = false) {
  for (const s of [-1, 1]) b.cap(0.1, 0.3, coat, { p: [s * 0.4, up ? 1.05 : 0.85, 0.22], r: [up ? -2 : -1.1, 0, 0], gloss: 0.95, anim: A.JAW, phase: -s * 0.5, pivot: [s * 0.4, 0.95, 0] });
}
function gnome() {
  const b = new Build(M.PLASTIC, 1); gnomeBody(b, 0x2f6fc2, 0xd42a24); gnomeArms(b, 0x2f6fc2);
  b.rod([0.4, 0.75, 0.42], [0.42, 0.85, 1.25], 0.035, 0x8a5a2b); b.box(0.32, 0.03, 0.34, steel, { p: [0.42, 0.86, 1.36], gloss: 1, bev: 0.01 });
  return b.done();
}
function goldGnome() {
  const b = new Build(M.PLASTIC, 1); gnomeBody(b, 0xf0c23a, 0xffd860, 0xd8a020); gnomeArms(b, 0xf0c23a, true);
  b.sph(0.42, 0x6a4a2a, { p: [0, 0.95, -0.55], gloss: 0.3, seg: 10 }); b.tor(0.16, 0.05, 0xf0c23a, { p: [0, 1.36, -0.5], r: [PI / 2, 0, 0], gloss: 1 }); for (const s of [-1, 0, 1]) b.cyl(0.1, 0.1, 0.04, 0xffe27a, { p: [s * 0.12, 1.42, -0.5 + s * 0.05], r: [0.5, 0, s * 0.6], gloss: 1, emis: 0.35, seg: 10 });
  return b.done();
}
function anglerGnome() {
  const b = new Build(M.PLASTIC, 1); gnomeBody(b, 0x3f8a45, 0x7b3fa0, 0x5a4632); gnomeArms(b, 0x3f8a45, true);
  b.rod([0.35, 1.0, 0.4], [0.35, 2.7, 1.7], 0.035, 0x9a6a35, { r2: 0.015 }); b.rod([0.35, 2.7, 1.7], [0.35, 1.7, 1.8], 0.008, 0xffffff, { emis: 0.8 }); b.tor(0.08, 0.02, steel, { p: [0.35, 1.62, 1.8], gloss: 1, emis: 0.5 }); b.sph(0.08, 0xff4444, { p: [0.35, 2.0, 1.77], gloss: 1 });
  return b.done();
}
function barrowGnome() {
  const b = new Build(M.PLASTIC, 1); b.push([0, 0, -0.5]); gnomeBody(b, 0x8a5a2b, 0x2f8a4a); gnomeArms(b, 0x8a5a2b); b.pop();
  b.ext([[-0.75, 0], [0.75, 0], [0.98, 0.95], [-0.98, 0.95]], 0.12, 0x3f9a55, { p: [0, 0.42, 1.2], r: [-0.25, 0, 0], gloss: 0.9 }); b.box(1.6, 0.12, 1.0, 0x3f9a55, { p: [0, 0.5, 0.7], gloss: 0.9 }); for (const s of [-1, 1]) { b.box(0.12, 0.6, 1.0, 0x3f9a55, { p: [s * 0.82, 0.8, 0.7], r: [0, 0, -s * 0.2], gloss: 0.9 }); b.rod([s * 0.45, 0.85, -0.25], [s * 0.5, 0.45, 1.2], 0.05, 0x8a5a2b); }
  b.cyl(0.3, 0.3, 0.16, black, { p: [0, 0.3, 1.35], r: [0, 0, PI / 2], anim: A.SPIN_X, gloss: 0.4 }); const r = rnd(3); for (let i = 0; i < 7; i++) b.sph(0.22 + r() * 0.1, 0x5b3d22, { p: [(r() - 0.5) * 1.1, 0.72 + r() * 0.2, 0.4 + r() * 0.6], seg: 6 });
  return b.done();
}
function lanternGnome() {
  const b = new Build(M.PLASTIC, 1); gnomeBody(b, 0x8a2f5a, 0xe0a020); gnomeArms(b, 0x8a2f5a, true);
  b.rod([-0.38, 1.0, 0.4], [-0.38, 1.9, 0.55], 0.035, 0x3a3a3a); b.rod([-0.38, 1.9, 0.55], [-0.38, 1.85, 0.95], 0.03, 0x3a3a3a); b.cyl(0.18, 0.18, 0.34, 0xffd070, { p: [-0.38, 1.55, 0.95], seg: 6, emis: 3 }); b.cone(0.25, 0.2, 0x3a3a3a, { p: [-0.38, 1.82, 0.95], seg: 6 }); b.cyl(0.2, 0.2, 0.05, 0x3a3a3a, { p: [-0.38, 1.36, 0.95], seg: 6 });
  return b.done();
}
const feather = sheet(2, 4, (u, v) => { const w = Math.sin(Math.min(1, v + 0.12) * PI * 0.9) * 0.24; return [(u - 0.5) * w, 0.04 * Math.sin(v * 3), v * 0.55]; });
function flamingo() {
  const b = new Build(), p = 0xff5f9a, d = 0xe03a78;
  for (const s of [-1, 1]) { const pv: [number, number, number] = [s * 0.22, 2.1, 0], o = { anim: A.SWING, phase: s > 0 ? 0 : PI, pivot: pv }; b.rod(pv, [s * 0.24, 1.05, -0.12], 0.05, 0x8a8f94, { ...o, gloss: 1 }); b.rod([s * 0.24, 1.05, -0.12], [s * 0.24, 0.03, 0.05], 0.045, 0x8a8f94, { ...o, gloss: 1 }); b.box(0.24, 0.06, 0.45, d, { p: [s * 0.24, 0.04, 0.15], ...o }); }
  b.sph(0.68, p, { p: [0, 2.45, -0.1], s: [0.85, 0.85, 1.35], gloss: 0.95, seg: 14 }); b.cone(0.38, 0.8, d, { p: [0, 2.6, -1.15], r: [-PI / 2 - 0.3, 0, 0], gloss: 0.9 }); for (const s of [-1, 1]) { b.sph(0.5, d, { p: [s * 0.45, 2.5, -0.25], s: [0.35, 0.7, 1.2], gloss: 0.8 }); for (let i = 0; i < 9; i++) b.geo(feather, i % 2 ? p : d, { p: [s * (0.6 - (i % 3) * 0.02), 2.72 - (i % 3) * 0.17, 0.1 - Math.floor(i / 3) * 0.3], r: [2.95, 0, s * 1.35], gloss: 0.6, ao: 0 }); }
  const n: [number, number, number][] = [[0, 2.7, 0.65], [0, 3.15, 1.0], [0, 3.6, 0.9], [0, 3.95, 0.95]]; for (let i = 0; i < 3; i++) b.rod(n[i], n[i + 1], 0.17 - i * 0.02, p, { gloss: 0.95, seg: 8, r2: 0.15 - i * 0.02 }); for (const q of n) b.sph(0.165, p, { p: q, gloss: 0.95, seg: 8 });
  b.sph(0.26, p, { p: [0, 4.05, 1.05], s: [0.9, 0.9, 1.15], gloss: 0.95 }); b.cone(0.13, 0.6, 0xf4f0e0, { p: [0, 3.92, 1.5], r: [PI / 2 + 0.4, 0, 0], gloss: 1 }); b.cone(0.1, 0.26, black, { p: [0, 3.76, 1.78], r: [PI / 2 + 0.9, 0, 0], gloss: 1 }); eyes(b, 0.21, 4.12, 1.15, 0.055, 0xff2510, 2);
  return b.done();
}
function gnomeKing() {
  const b = new Build(M.PLASTIC, 1.5); b.push([0, 0, 0], [0, 0, 0], 3.1); gnomeBody(b, 0x7a1f8a, 0xd42a24, 0xf0c23a); gnomeArms(b, 0x7a1f8a, true); for (let i = 0; i < 8; i++) b.cone(0.07, 0.22, 0xf0c23a, { p: [Math.sin(i * PI / 4) * 0.32, 1.55, Math.cos(i * PI / 4) * 0.32], gloss: 1, seg: 4 }); b.cyl(0.33, 0.33, 0.12, 0xf0c23a, { p: [0, 1.42, 0], gloss: 1, seg: 14 });
  b.rod([0.4, 0.1, 0.55], [0.4, 2.0, 0.6], 0.045, 0x8a5a2b); for (let i = -2; i <= 2; i++) b.rod([0.4 + i * 0.1, 2.02, 0.6], [0.4 + i * 0.1, 2.35, 0.65], 0.025, steel, { gloss: 1 }); b.box(0.5, 0.06, 0.06, steel, { p: [0.4, 2.02, 0.6], gloss: 1 }); b.pop();
  return b.done();
}

export const enemyModels: Record<string, () => THREE.BufferGeometry> = {
  ant: () => ant(0x7a2b1a, 0x3a130c), fireant: () => ant(0xd8431a, 0x5a1408, true), stinkbug, spider, wasp, dungbeetle, stagbeetle, mole,
  mouse, stapler, alarmclock, drone, razor, toaster, vacuum, gnome, goldgnome: goldGnome, angler: anglerGnome, barrow: barrowGnome, lantern: lanternGnome, flamingo, gnomeking: gnomeKing,
};
