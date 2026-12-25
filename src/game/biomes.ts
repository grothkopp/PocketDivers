import type { Grade } from '../engine/render';

export type Weather = 'pollen' | 'sand' | 'snow' | 'ember' | 'dust';
export interface Biome {
  id: string;
  ground: [number, number, number]; path: number; hazard: number; hazardGlow: number;
  /** 0 organic, 1 sand ripples, 2 ice, 3 coal bed, 4 concrete, 5 cotton snow on wood */
  style: number;
  rough: number;
  grass: { dens: number; h: number; w: number; root: number; tip: number; bend: number };
  sun: number; sunI: number; sunDir: [number, number, number]; sky: number; gnd: number; hemiI: number; env: number;
  fog: number; fogNear: number; fogFar: number;
  rim: number; rimK: number;
  grade: Grade;
  weather: Weather; weatherCol: number;
  hills: number;
  /** [prop, weight, min scale, max scale] */
  small: [string, number, number, number][];
  mid: [string, number, number, number][];
  big: [string, number, number, number][];
  wall: [string, number, number][];
  dust: number;
  hazardKind: 'mud' | 'burn' | 'shock' | 'slip';
  music: string;
  /** shadows from above: scale, strength, how much they move */
  cook: [number, number, number];
  /** what settles on top of things: colour, amount */
  dustTop: [number, number];
  /** reflected surroundings: overhead, horizon, below, glow of the sun side */
  envSky: [number, number, number, number];
}
const G = (o: Partial<Grade>): Grade => ({ exposure: 0.92, lift: 0, gain: 1, sat: 1.12, contrast: 1.08, vignette: 0.95, bloom: 0.55, ...o });

export const biomes: Record<string, Biome> = {
  garten: {
    id: 'garten', ground: [0x56782f, 0x7fa03e, 0x6a5433], path: 0x8d6c45, hazard: 0x4a3a28, hazardGlow: 0, style: 0, rough: 0.95,
    grass: { dens: 1, h: 1.15, w: 0.085, root: 0x3f6424, tip: 0xb4cf55, bend: 0.5 },
    sun: 0xffe2b0, sunI: 4.0, sunDir: [-0.62, 0.72, 0.34], sky: 0xbfe3ff, gnd: 0x4a5a2a, hemiI: 1.35, env: 0.6, fog: 0xa9c48a, fogNear: 34, fogFar: 74, rim: 0xffe9b8, rimK: 0.3,
    grade: G({ exposure: 1.02, sat: 1.06 }), weather: 'pollen', weatherCol: 0xfff3c0, hills: 1.5,
    small: [['clover', 5, 0.8, 1.3], ['pebble', 2, 0.3, 0.6], ['violet', 3, 0.7, 1], ['acorn', 1, 0.9, 1.2], ['capRed', 0.5, 0.45, 0.45], ['capGold', 0.5, 0.45, 0.45]],
    mid: [['flyagaric', 3, 0.7, 1.15], ['browncap', 3, 0.8, 1.3], ['daisy', 4, 0.9, 1.35], ['poppy', 2, 0.9, 1.3], ['dandelion', 2, 0.9, 1.2], ['pebble', 2, 0.9, 1.4]],
    big: [['twig', 3, 0.9, 1.3], ['canGreen', 1.4, 1, 1], ['can', 1, 1, 1], ['pot', 1, 1, 1.15], ['boulder', 2, 0.9, 1.4], ['wateringcan', 0.5, 1, 1.1]],
    wall: [['boulder', 1.6, 2.6], ['pot', 1.4, 1.9], ['flyagaric', 1.9, 2.8], ['wateringcan', 1.2, 1.5], ['daisy', 1.6, 2.2]], dust: 0x9c8258, hazardKind: 'mud', music: 'garten',
    cook: [0.035, 0.62, 1], dustTop: [0x8a9a3a, 0.12], envSky: [0x6fa8e8, 0xd8ecd0, 0x4a5a24, 0xffe8b8],
  },
  sandkasten: {
    id: 'sandkasten', ground: [0xf0d8a4, 0xf8e6bc, 0xe2bd84], path: 0xc49a68, hazard: 0x3f8fa0, hazardGlow: 0, style: 1, rough: 0.98,
    grass: { dens: 0.3, h: 0.8, w: 0.05, root: 0x6a8a3a, tip: 0xa8c860, bend: 0.8 },
    sun: 0xfff0d0, sunI: 4.1, sunDir: [-0.75, 0.55, 0.3], sky: 0xa8ccf6, gnd: 0x9a90b0, hemiI: 1.3, env: 0.5, fog: 0xcfe4ee, fogNear: 32, fogFar: 70, rim: 0xe0f0ff, rimK: 0.25,
    grade: G({ exposure: 0.76, contrast: 1.1 }), weather: 'sand', weatherCol: 0xffe6b0, hills: 2.2,
    small: [['shell', 4, 0.5, 0.9], ['sandrock', 2, 0.3, 0.6], ['capGold', 1, 0.45, 0.45], ['capRed', 0.7, 0.45, 0.45], ['clover', 1, 0.8, 1.2]],
    mid: [['tower', 5, 0.7, 1.05], ['shell', 2, 1, 1.5], ['sandrock', 3, 0.8, 1.4], ['starfish', 0.4, 1.2, 1.6], ['daisy', 0.8, 0.9, 1.2]],
    big: [['castle', 2.4, 0.9, 1.1], ['bucket', 2.6, 1, 1.15], ['shovel', 2.6, 1, 1.2], ['sunscreen', 1.6, 1, 1.1], ['canBlue', 1, 1, 1]],
    wall: [['castle', 1.5, 2], ['bucket', 1.6, 2.2], ['sandrock', 2.4, 4], ['sunscreen', 1.4, 1.8]], dust: 0xe8c78c, hazardKind: 'mud', music: 'wueste',
    cook: [0.018, 0.35, 2], dustTop: [0xf0d8a4, 0.32], envSky: [0x4a90f0, 0xe8f0f4, 0xb08a58, 0xfff0d0],
  },
  gefrierfach: {
    id: 'gefrierfach', ground: [0x9cc4e2, 0x7fb0d8, 0xc4def0], path: 0xe6eef4, hazard: 0x3a86cc, hazardGlow: 0.12, style: 2, rough: 0.55,
    grass: { dens: 0.16, h: 0.5, w: 0.07, root: 0xaed4ea, tip: 0xffffff, bend: 0.03 },
    sun: 0xffe0b8, sunI: 3.6, sunDir: [-0.75, 0.42, 0.35], sky: 0xa8cdf4, gnd: 0x6a8ac0, hemiI: 1.15, env: 0.6, fog: 0x7fa6d8, fogNear: 30, fogFar: 66, rim: 0xaee6ff, rimK: 0.45,
    grade: G({ exposure: 0.68, sat: 1.15, contrast: 1.12, bloom: 0.5 }), weather: 'snow', weatherCol: 0xffffff, hills: 1.6,
    small: [['pea', 4, 0.6, 1], ['corn', 3, 0.6, 1], ['snowmound', 2, 0.3, 0.5], ['capRed', 1.5, 0.45, 0.45]],
    mid: [['crystal', 5, 0.8, 1.4], ['icecube', 1, 0.8, 1.2], ['snowmound', 0.7, 0.7, 1.1], ['carrot', 4, 0.9, 1.1]],
    big: [['crystalBig', 3, 1.2, 1.7], ['fishfingers', 3.5, 1, 1.25], ['icecube', 1.4, 1.4, 2], ['lolly', 3.5, 1.1, 1.4]],
    wall: [['icecube', 2.4, 4], ['crystalBig', 2, 3.2], ['fishfingers', 1.7, 2.3], ['snowmound', 2.4, 3.6]], dust: 0xf2faff, hazardKind: 'slip', music: 'eis',
    cook: [0.018, 0.35, 1], dustTop: [0xf2f8ff, 0.6], envSky: [0x4a7ae0, 0xb8dcff, 0x6a90c8, 0xffc890],
  },
  grillplatz: {
    id: 'grillplatz', ground: [0x3b342f, 0x544a43, 0x2a2522], path: 0x786a5e, hazard: 0xff5a14, hazardGlow: 2.6, style: 3, rough: 0.9,
    grass: { dens: 0.05, h: 0.45, w: 0.04, root: 0x55504a, tip: 0xb0a89c, bend: 0.3 },
    sun: 0xffd0a0, sunI: 3.6, sunDir: [-0.7, 0.5, 0.25], sky: 0xb09890, gnd: 0xa04a24, hemiI: 1.7, env: 0.7, fog: 0x6a3a2a, fogNear: 28, fogFar: 64, rim: 0xff7a30, rimK: 0.6,
    grade: G({ exposure: 1.3, sat: 1.15, contrast: 1.12, bloom: 0.9, vignette: 1.0 }), weather: 'ember', weatherCol: 0xff8a30, hills: 1.8,
    small: [['coal', 4, 0.3, 0.6], ['bone', 1.5, 0.6, 1], ['capRed', 1, 0.45, 0.45]],
    mid: [['coal', 4, 0.8, 1.3], ['coalHot', 4, 0.8, 1.3], ['bone', 1, 1, 1.4]],
    big: [['coalBig', 3, 0.9, 1.3], ['sausage', 2.4, 1, 1.3], ['ketchup', 1, 1, 1], ['mustard', 1, 1, 1], ['fork', 1.3, 1, 1.2], ['can', 0.8, 1, 1]],
    wall: [['coalBig', 1.8, 3], ['coalHot', 2.4, 3.6], ['ketchup', 1.4, 1.8], ['sausage', 1.7, 2.4]], dust: 0x8a7a6e, hazardKind: 'burn', music: 'grill',
    cook: [0.022, 0.55, 3], dustTop: [0x8a8078, 0.35], envSky: [0x3a2a34, 0x8a4028, 0xc84010, 0xffa050],
  },
  keller: {
    id: 'keller', ground: [0x4d5566, 0x5e6678, 0x3c4252], path: 0x6e7486, hazard: 0x3ac8ff, hazardGlow: 1.3, style: 4, rough: 0.72,
    grass: { dens: 0.03, h: 0.35, w: 0.03, root: 0x6a7080, tip: 0x9aa0b0, bend: 0.2 },
    sun: 0xeaf0ff, sunI: 4.2, sunDir: [-0.4, 0.8, 0.45], sky: 0x9aa4c8, gnd: 0x5a4a52, hemiI: 1.3, env: 1.0, fog: 0x232842, fogNear: 26, fogFar: 58, rim: 0x7aa0ff, rimK: 0.75,
    grade: G({ exposure: 0.8, sat: 1.06, contrast: 1.12, bloom: 1.0, vignette: 1.1 }), weather: 'dust', weatherCol: 0xb8c4ff, hills: 0.35,
    small: [['screw', 4, 0.5, 0.8], ['nut', 4, 0.4, 0.8], ['bulbCyan', 1, 0.5, 0.6]],
    mid: [['bulb', 2, 0.9, 1.2], ['bulbPink', 2.4, 0.9, 1.2], ['bulbCyan', 2.4, 0.9, 1.2], ['nut', 1, 1.1, 1.5], ['screw', 1.4, 1.1, 1.5]],
    big: [['carton', 2.4, 0.9, 1.25], ['paintcan', 1.6, 1, 1.1], ['bigbattery', 2, 1, 1.15], ['sock', 1.3, 1.1, 1.4], ['board', 1.8, 1, 1.3]],
    wall: [['carton', 1.8, 2.8], ['paintcan', 1.6, 2.2], ['bigbattery', 1.8, 2.6]], dust: 0x9aa0b4, hazardKind: 'shock', music: 'keller',
    cook: [0.04, 0.72, 0], dustTop: [0x8a92a8, 0.35], envSky: [0x3a4668, 0x5a6280, 0x2a2830, 0xd0dcff],
  },
  bescherung: {
    id: 'bescherung', ground: [0xf3f1f4, 0xe2e4f0, 0xcfd6ea], path: 0xb98a5c, hazard: 0x8a5a34, hazardGlow: 0, style: 5, rough: 0.92,
    grass: { dens: 0.1, h: 0.7, w: 0.045, root: 0x2f6f3e, tip: 0x6fae6a, bend: 0.2 },
    sun: 0xffdcb0, sunI: 3.1, sunDir: [-0.6, 0.55, 0.42], sky: 0xc4c8ee, gnd: 0xb07a50, hemiI: 1.2, env: 0.7, fog: 0x6f6590, fogNear: 28, fogFar: 64, rim: 0xffc07a, rimK: 0.5,
    grade: G({ exposure: 0.74, sat: 1.12, contrast: 1.1, bloom: 0.8, vignette: 1.2 }), weather: 'snow', weatherCol: 0xffffff, hills: 1.3,
    small: [['walnut', 3, 0.5, 0.8], ['gingerbread', 0.7, 0.7, 1], ['firtwig', 3, 0.6, 1]],
    mid: [['baubleRed', 2, 0.6, 1], ['baubleBlue', 2, 0.6, 1], ['baubleGold', 2, 0.6, 1], ['candycane', 2, 0.8, 1.1], ['candle', 3, 0.7, 1], ['gingerbread', 0.4, 1.2, 1.5]],
    big: [['presentA', 2, 0.9, 1.2], ['presentB', 2, 0.9, 1.2], ['presentC', 2, 0.9, 1.2], ['cinnamon', 1.4, 1.2, 1.7], ['snowmound', 1.4, 1, 1.6]],
    wall: [['presentA', 1.7, 2.6], ['presentB', 1.8, 2.8], ['presentC', 1.6, 2.4], ['baubleRed', 1.9, 2.8], ['baubleGold', 1.9, 2.8]], dust: 0xffffff, hazardKind: 'slip', music: 'bescherung',
    cook: [0.022, 0.4, 1], dustTop: [0xf6f4fa, 0.3], envSky: [0x3a4080, 0xb88a60, 0x8a5a34, 0xffd090],
  },
};
