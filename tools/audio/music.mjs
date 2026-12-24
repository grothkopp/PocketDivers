// Composes and renders the whole score with a General MIDI sound bank.
// Usage: node music.mjs <spessasynth dist/index.js> <GeneralUser.sf2> <out dir> [song ...]
// Every mission song has two layers of identical length: "a" explores, "b" fights. The game fades between them.
import fs from 'fs';
import { pathToFileURL } from 'url';
const [, , lib, bank, out, ...only] = process.argv;
const { SpessaSynthProcessor, SoundBankLoader, audioToWav } = await import(pathToFileURL(lib).href);
const SR = 44100, sf = fs.readFileSync(bank);
const sb = SoundBankLoader.fromArrayBuffer(sf.buffer.slice(sf.byteOffset, sf.byteOffset + sf.byteLength));
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const scales = { min: [0, 2, 3, 5, 7, 8, 10], maj: [0, 2, 4, 5, 7, 9, 11], phr: [0, 1, 4, 5, 7, 8, 10] };
const CH = { i: [0, 'm'], iv: [5, 'm'], v: [7, 'm'], V: [7, 'M'], VI: [8, 'M'], III: [3, 'M'], VII: [10, 'M'], N: [1, 'M'], I: [0, 'M'], IV: [5, 'M'], vi: [9, 'm'], ii: [2, 'm'], iii: [4, 'm'], V7: [7, '7'], II7: [2, '7'], io: [0, 'o'], ivo: [6, 'o'] };
const Q = { m: [0, 3, 7], M: [0, 4, 7], 7: [0, 4, 7, 10], o: [0, 3, 6, 9] };
/** degree notation: 5, below, 5' above, # raised; durations in eighths */
const deg = (s, sc) => { const m = /^(\d)(#|b)?([',]*)$/.exec(s); if (!m) throw new Error(s); let n = sc[+m[1] - 1] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); for (const c of m[3]) n += c === ',' ? -12 : 12; return n; };
const THEME_A = "1/3 5,/1 1/2 2/2 | 3/4 2/2 1/2 | 3/3 4/1 3/2 1/2 | 2/6 5,/2 | 1/3 5,/1 1/2 3/2 | 4/3 6/1 5/2 4/2 | 5/4 2/2 7#,/2 | 5,/6 r/2";
const THEME_B = "5/3 5/1 5/2 3/2 | 4/3 4/1 4/2 2/2 | 3/3 4/1 3/2 1/2 | 2/4 7#,/4 | 1/3 3/1 6/4 | 5/3 3/1 5/4 | 4/2 5/2 6/2 4/2 | 5/6 r/2";
const THEME_B2 = "5/3 5/1 5/2 3/2 | 4/3 4/1 4/2 2/2 | 3/3 4/1 5/2 1'/2 | 7#/4 5/4 | 6/3 5/1 4/4 | 5/3 4/1 3/4 | 4/2 3/2 2/2 4/2 | 2/2 7#,/2 5,/2 r/2";
const PA = 'i i VI VII i iv V V', PB = 'III VII i V VI III iv V', PC = 'i VI iv V i N ivo V';

class Song {
  constructor(o) { Object.assign(this, { swing: 0 }, o); this.sc = scales[o.scale]; this.ch = o.prog.split(' ').filter(Boolean).map(c => CH[c]); this.bars = this.ch.length; this.e = 60 / o.bpm / 2; this.len = this.bars * 8 * this.e; this.parts = []; }
  tr(layer, prog, vol, o = {}) { const p = { layer, prog, bank: 0, vol, pan: 64, rev: 45, drum: false, ev: [], ...o }; this.parts.push(p); return p; }
  t(bar, eighth) { return (bar * 8 + eighth) * this.e; }
  n(p, bar, e, dur, note, vel) { const j = (rnd() - 0.5) * 0.012, sw = this.swing && e % 2 === 1 ? this.swing * this.e : 0; p.ev.push([Math.max(0, this.t(bar, e) + j + sw), dur * this.e, Math.round(note), Math.max(1, Math.min(127, Math.round(vel * (0.92 + rnd() * 0.16))))]); }
  mel(p, text, bar0, oct = 0, vel = 90, leg = 0.92) { text.split('|').forEach((b, i) => { let e = 0; for (const k of b.trim().split(/\s+/)) { const [d, l] = k.split('/'); if (d !== 'r') this.n(p, bar0 + i, e, +l * leg, this.root + oct * 12 + deg(d, this.sc), vel * (e === 0 ? 1.08 : 1)); e += +l; } }); return p; }
  notes(bar, base) { const [r, q] = this.ch[bar]; return Q[q].map(x => base + ((this.root + r) % 12) + x); }
  each(f, from = 0, to = this.bars) { for (let b = from; b < to; b++) f(b, this.ch[b]); }
  /** chord hits: pattern of 16 characters, one per sixteenth: . rest, digits = loudness */
  chords(p, pat, base, dur = 0.8, from = 0, to = this.bars) { this.each(b => { const P = Array.isArray(pat) ? pat[b % pat.length] : pat; [...P].forEach((c, i) => { if (c !== '.') for (const n of this.notes(b, base)) this.n(p, b, i / 2, dur, n, 30 + +c * 10); }); }, from, to); return p; }
  pad(p, base, vel, from = 0, to = this.bars) { let last = null; this.each(b => { const N = this.notes(b, base).slice(0, 3).map(n => { while (n - base > 11) n -= 12; return n; }).sort((x, y) => x - y); for (const n of N) this.n(p, b, 0, 8.05, n, vel); last = N; }, from, to); return p; }
  /** arpeggio over chord tones, index string in sixteenths; a-g reach into the next octaves */
  arp(p, pat, base, dur = 0.45, vel = 80, from = 0, to = this.bars) { this.each(b => { const N = this.notes(b, base).slice(0, 3), all = [...N, ...N.map(n => n + 12), ...N.map(n => n + 24)]; [...pat].forEach((c, i) => { if (c === '.') return; const k = c >= 'a' ? c.charCodeAt(0) - 87 : +c; this.n(p, b, i / 2, dur, all[k % all.length], vel * (i % 4 === 0 ? 1.12 : i % 2 ? 0.8 : 0.93)); }); }, from, to); return p; }
  bass(p, pat, base, dur = 0.9, vel = 95, from = 0, to = this.bars) { this.each(b => { const [r, q] = this.ch[b], n0 = base + ((this.root + r) % 12); [...pat].forEach((c, i) => { if (c === '.') return; this.n(p, b, i / 2, dur, n0 + ({ 1: 0, 5: -5, 8: 12, 3: q === 'm' || q === 'o' ? 3 : 4, 7: 10 })[c], vel * (i === 0 ? 1.1 : 0.95)); }); }, from, to); return p; }
  drum(p, note, pat, from = 0, to = this.bars, vel = 1) { const P = Array.isArray(pat) ? pat : [pat]; this.each(b => { [...P[(b - from) % P.length]].forEach((c, i) => { if (c !== '.') this.n(p, b, i / 2, 0.4, note, vel * (28 + +c * 11)); }); }, from, to); return p; }
  roll(p, note, bar, e0, e1, v0, v1, step = 0.25) { for (let e = e0; e < e1; e += step) this.n(p, bar, e, 0.2, note, v0 + (v1 - v0) * (e - e0) / (e1 - e0)); return p; }
}

const songs = {
  menu() { // the municipal brass band has been told this is a war
    const s = new Song({ bpm: 106, root: 58, scale: 'maj', prog: 'I I vi V7 I IV II7 V7  I I vi V7 IV I V7 I  vi iii IV I ii I II7 V7' });
    const A = "1/3 5,/1 1/2 2/2 | 3/4 2/2 1/2 | 3/3 4/1 3/2 1/2 | 2/6 5,/2 | 1/3 5,/1 1/2 3/2 | 4/3 6/1 5/2 4/2 | 3/4 2/2 1#/2 | 2/6 r/2", A2 = "1/3 5,/1 1/2 2/2 | 3/4 2/2 1/2 | 3/3 4/1 3/2 1/2 | 2/4 5/4 | 6/3 5/1 4/2 6/2 | 5/3 3/1 1/4 | 2/3 2/1 3/2 2/2 | 1/6 r/2", C = "1'/4 7/2 6/2 | 7/4 5/4 | 6/3 5/1 4/2 6/2 | 5/6 3/2 | 4/3 3/1 2/2 4/2 | 3/4 1/4 | 2/3 3/1 4#/2 6/2 | 5/6 r/2";
    s.bass(s.tr('a', 58, 104), '1.......5.......', 34, 1.5, 92); s.chords(s.tr('a', 60, 74, { pan: 44 }), '....6.......6.5.', 53, 0.55); s.chords(s.tr('a', 57, 52, { pan: 84 }), '....5.......5...', 53, 0.5);
    s.mel(s.tr('a', 56, 92, { pan: 58 }), A, 0, 0, 84); s.mel(s.tr('a', 56, 96, { pan: 58 }), A2, 8, 0, 92); s.mel(s.tr('a', 57, 72, { pan: 80 }), A2, 8, -1, 84); s.mel(s.tr('a', 9, 60, { pan: 74 }), A2, 8, 1, 70);
    s.mel(s.tr('a', 71, 84, { pan: 50 }), C, 16, 0, 84); s.mel(s.tr('a', 60, 74), C, 16, -1, 76); s.pad(s.tr('a', 52, 66, { rev: 80 }), 58, 70, 16, 24); s.arp(s.tr('a', 72, 50, { pan: 94, rev: 70 }), 'a.8.7.8.a.8.7.6.', 58, 0.35, 66, 8, 16);
    const d = s.tr('a', 48, 92, { drum: true, rev: 55 }); s.drum(d, 38, ['..3.6.3.4.3.6.33', '..3.6.3.4.336444']); s.drum(d, 36, '7.......6.......'); s.drum(d, 59, '..............4.', 0, 24); s.drum(d, 49, '6...............', 8, 9); s.drum(d, 49, '6...............', 16, 17); s.roll(d, 38, 23, 4, 8, 40, 100);
    const ti = s.tr('a', 47, 84, { rev: 60 }); s.bass(ti, '1...............', 34, 1, 80, 8, 16); return s;
  },
  garten() { // vegetable patch, treated like a jungle war
    const s = new Song({ bpm: 126, root: 62, scale: 'min', prog: `${PA} ${PB} ${PC}` });
    s.bass(s.tr('a', 43, 92), '1.....1.5.......', 38, 0.7, 88); s.chords(s.tr('a', 45, 96, { pan: 46 }), '....5.....5.4...', 57, 0.4); s.arp(s.tr('a', 46, 66, { pan: 92, rev: 70 }), '0.1.2.3.4.3.2.1.', 50, 0.8, 62); s.mel(s.tr('a', 71, 86, { pan: 56, rev: 65 }), "r/8 | 5/1 4/1 3/2 r/4 | r/8 | 2/1 3/1 4/2 r/4 | r/8 | 6/1 5/1 4/2 r/4 | 5/2 r/6 | r/8", 0, 0, 72); s.mel(s.tr('a', 70, 78, { pan: 74 }), THEME_B, 8, -1, 72, 0.7);
    s.mel(s.tr('a', 73, 62, { pan: 66, rev: 85 }), "r/4 1'/4 | 6/8 | r/4 4/4 | 5/8 | r/4 1'/4 | 2b'/8 | 1'/8 | 7#/8", 16, 0, 66); s.pad(s.tr('a', 49, 46, { rev: 80 }), 50, 58); const d = s.tr('a', 0, 66, { drum: true }); s.drum(d, 70, '4.2.3.2.4.2.3.2.'); s.drum(d, 76, ['......3...3.....', '......3.....3.3.']); s.drum(d, 77, '..........3.....');
    fight(s, { ost: '0012001200120321', brass: 0, cymb: [0, 8, 16] }); return s;
  },
  wueste() { // sandpit at high noon
    const s = new Song({ bpm: 118, root: 64, scale: 'phr', prog: 'I I N I I iv N I  iv I N I iv iv N N  I N I N iv I N I' });
    const A = "5/3 6/1 5/2 4/2 | 3/4 2/2 1/2 | 2/3 3/1 4/2 2/2 | 3/2 2/1 1/5 | 5/3 6/1 5/2 7/2 | 1'/3 7/1 6/2 4/2 | 6/3 5/1 4/2 2/2 | 1/6 r/2", B = "1'/3 7/1 6/2 5/2 | 5/4 3/2 1/2 | 2/3 3/1 4/2 6/2 | 5/6 r/2 | 1'/3 2'/1 1'/2 6/2 | 4/3 5/1 6/4 | 2/2 3/2 4/2 6/2 | 6/4 5/4";
    s.pad(s.tr('a', 43, 56, { rev: 60 }), 40, 60); s.bass(s.tr('a', 32, 88), '1.....1.....5...', 40, 0.9, 84); s.mel(s.tr('a', 104, 82, { pan: 50, rev: 70 }), A, 0, 0, 80, 0.8); s.mel(s.tr('a', 111, 58, { pan: 72, rev: 90 }), B, 8, 0, 66); s.arp(s.tr('a', 105, 66, { pan: 86 }), '0.1.2.1.0.1.2.1.', 52, 0.4, 62, 16, 24); s.mel(s.tr('a', 78, 56, { bank: 11, rev: 95, pan: 60 }), "r/2 5/2 1'/4 | r/8 | r/2 5/2 3'/4 | 2'/8 | r/2 1'/2 6/4 | 5/8 | r/2 4/2 2/4 | 1/8", 16, 0, 66);
    const d = s.tr('a', 0, 78, { drum: true }); s.drum(d, 54, '4.2.4.2.4.2.4.22'); s.drum(d, 64, '6.....4...6.....'); s.drum(d, 63, '...3..3....3..33'); s.drum(d, 85, ['............4.44', '................']);
    fight(s, { ost: '0.10021.0.100212', brass: 0, A, B, B2: A, guitar: true, cymb: [0, 8, 16] }); return s;
  },
  eis() { // freezer compartment, minus eighteen, nobody closed the door
    const s = new Song({ bpm: 112, root: 57, scale: 'min', prog: `${PA} ${PB} ${PC}` });
    s.arp(s.tr('a', 8, 78, { pan: 48, rev: 85 }), '0.2.4.5.7.5.4.2.', 69, 0.9, 62); s.pad(s.tr('a', 92, 44, { rev: 90 }), 57, 58); s.pad(s.tr('a', 53, 54, { rev: 95 }), 57, 56, 8, 24); s.bass(s.tr('a', 45, 80), '1.....1.8.....5.', 33, 0.6, 78); s.mel(s.tr('a', 68, 70, { rev: 85, pan: 56 }), THEME_A, 0, 1, 64); s.mel(s.tr('a', 40, 60, { rev: 85, pan: 70 }), THEME_B, 8, 1, 62); s.mel(s.tr('a', 112, 40, { rev: 90, pan: 90 }), "5'/8 | r/8 | 1'/8 | r/8 | 3'/8 | r/8 | 5'/8 | r/8", 16, 1, 60);
    const d = s.tr('a', 0, 58, { drum: true, rev: 80 }); s.drum(d, 83, '3.2.3.2.3.2.3.2.', 8, 24); s.drum(d, 81, ['3...............', '................', '........2.......', '................']);
    fight(s, { ost: '0123012301230123', brass: 0, bells: true, cymb: [0, 8, 16] }); return s;
  },
  bescherung() { // the presents are armed
    const s = new Song({ bpm: 132, root: 55, scale: 'min', prog: `${PA} ${PB} ${PC}` });
    s.mel(s.tr('a', 10, 100, { rev: 85, pan: 56 }), THEME_A, 0, 2, 78); s.mel(s.tr('a', 9, 62, { rev: 80, pan: 76 }), THEME_B, 8, 2, 66); s.arp(s.tr('a', 10, 62, { rev: 85, pan: 82 }), '0.2.1.2.0.2.1.2.', 67, 0.6, 56); s.chords(s.tr('a', 45, 84, { pan: 42 }), '....5.......5...', 55, 0.4); s.bass(s.tr('a', 43, 84), '1.......5.......', 31, 0.8, 84); s.pad(s.tr('a', 52, 46, { rev: 95 }), 55, 56, 16, 24); s.mel(s.tr('a', 71, 66, { rev: 70 }), "r/4 1'/1 7/1 6/2 | 5/4 r/4 | r/4 6/1 5/1 4/2 | 5/8 | r/4 1'/1 7/1 6/2 | 4/8 | 4#/8 | 5/8", 16, 0, 64);
    const d = s.tr('a', 0, 70, { drum: true, rev: 60 }); s.drum(d, 83, '5.3.4.3.5.3.4.3.'); s.drum(d, 76, '....2.......2.2.');
    fight(s, { ost: '0021002100210321', brass: 0, organ: true, bells: true, sleigh: true, cymb: [0, 8, 16] }); return s;
  },
  keller() { // the hobby basement has a filing system and it hates you
    const s = new Song({ bpm: 120, root: 60, scale: 'min', swing: 0.16, prog: `${PA} ${PB} ${PC}` });
    s.each(b => { const p = s.wb ??= s.tr('a', 32, 104, { pan: 60, rev: 20 }); const [r, q] = s.ch[b], n = 36 + ((s.root + r) % 12), t = q === 'm' || q === 'o' ? 3 : 4, nx = 36 + ((s.root + s.ch[(b + 1) % s.bars][0]) % 12); [n, n + t, n + 7, nx > n ? nx - 1 : nx + 1].forEach((x, i) => s.n(p, b, i * 2, 1.8, x, 92)); });
    s.chords(s.tr('a', 11, 74, { pan: 84, rev: 60 }), ['......4.....3...', '..........4.....'], 60, 1.6); s.mel(s.tr('a', 59, 74, { pan: 50, rev: 60 }), "r/2 5/1 4#/1 5/4 | r/3 3/1 4/1 3/1 1/2 | r/2 3/1 2/1 1/4 | 2/6 r/2 | r/2 5/1 4#/1 5/4 | r/3 6/1 5/1 4/1 1/2 | 2/3 7#,/1 5,/4 | r/8", 0, 0, 78); s.mel(s.tr('a', 66, 62, { pan: 72, rev: 55 }), THEME_B, 8, -1, 72); s.pad(s.tr('a', 95, 30, { rev: 80 }), 48, 60, 16, 24);
    const d = s.tr('a', 40, 84, { drum: true, rev: 30 }); s.drum(d, 51, '6...5.4.6...5.4.'); s.drum(d, 44, '....5.......5...'); s.drum(d, 38, ['..........2.....', '......2.......3.']); const w = s.tr('a', 0, 62, { drum: true, rev: 25, pan: 90 }); s.drum(w, 76, ['4.44..4.........', '................', '..44.444..4.....', '................']); s.drum(w, 81, ['................', '4...............', '................', '................']);
    fight(s, { ost: '0.0.2.0.3.0.2.1.', brass: -1, saw: true, kit: 16, cymb: [0, 8, 16] }); return s;
  },
  grill() { // polka, but the grill won
    const s = new Song({ bpm: 142, root: 64, scale: 'min', prog: `${PA} ${PB} ${PC}` });
    s.bass(s.tr('a', 58, 96), '1.......5.......', 40, 0.9, 90); s.chords(s.tr('a', 21, 74, { pan: 44 }), '....6.......6...', 57, 0.45); s.mel(s.tr('a', 21, 86, { bank: 8, pan: 60 }), "1/1 2/1 1/1 7#,/1 1/2 5,/2 | 3/1 4/1 3/1 2/1 1/4 | 3/1 4/1 5/1 4/1 3/2 1/2 | 2/2 7,/2 5,/4 | 1/1 2/1 1/1 7#,/1 1/2 3/2 | 4/1 5/1 6/1 5/1 4/2 1/2 | 2/1 3/1 2/1 1/1 7#,/2 2/2 | 5,/4 r/4", 0, 0, 84, 0.75); s.mel(s.tr('a', 71, 72, { pan: 74 }), THEME_B, 8, 0, 76); s.arp(s.tr('a', 105, 62, { pan: 90 }), '0.2.1.2.0.2.1.2.', 52, 0.4, 70, 16, 24); s.chords(s.tr('a', 23, 50, { rev: 60 }), '5...............', 52, 7, 16, 24);
    const d = s.tr('a', 0, 74, { drum: true, rev: 25 }); s.drum(d, 36, '6.......6.......'); s.drum(d, 38, '....4.......4...'); s.drum(d, 42, '3.3.4.3.3.3.4.3.');
    fight(s, { ost: '0021002100210021', brass: 0, metal: true, kit: 16, cymb: [0, 4, 8, 12, 16, 20] }); return s;
  },
  drop() { const s = new Song({ bpm: 120, root: 62, scale: 'min', prog: 'i VI V i i', once: true }); const d = s.tr('a', 48, 118, { drum: true, rev: 60 }); s.roll(d, 38, 0, 0, 8, 20, 60); s.roll(d, 38, 1, 0, 8, 60, 118, 0.25); s.drum(d, 36, '9...............', 2, 3); s.drum(d, 59, '9...............', 2, 3); s.drum(d, 36, '9.....9.9.......', 2, 3); s.arp(s.tr('a', 48, 104), '0123456701234567', 50, 0.5, 90, 0, 2); s.chords(s.tr('a', 61, 112), ['..............9.', '..............9.', '9.....8.9.......'], 50, 1.4, 0, 3); s.pad(s.tr('a', 52, 100, { rev: 90 }), 62, 100, 2, 4); s.bass(s.tr('a', 47, 110, { rev: 60 }), '1.....1.1.......', 38, 1, 112, 2, 3); s.bass(s.tr('a', 58, 104), '1.....1.1.......', 38, 1.4, 105, 2, 3); return s; },
  win() { const s = new Song({ bpm: 116, root: 58, scale: 'maj', prog: 'I IV V7 I I I', once: true }); s.mel(s.tr('a', 56, 112), "5,/1 5,/1 1/2 1/1 2/1 3/2 | 4/3 6/1 5/2 4/2 | 5/2 5/1 6/1 7/2 2'/2 | 1'/8", 0, 0, 104); s.mel(s.tr('a', 60, 98), "5,/1 5,/1 1/2 1/1 2/1 3/2 | 4/3 6/1 5/2 4/2 | 5/2 5/1 6/1 7/2 2'/2 | 1'/8", 0, -1, 96); s.chords(s.tr('a', 57, 92), ['5.5.7...5.5.7...', '7.....5.7...7...', '7...6.6.7...7...', '9...............'], 53, 1.2, 0, 4); s.bass(s.tr('a', 58, 110), '1...5...1...5...', 34, 1.4, 104, 0, 3); s.bass(s.tr('a', 58, 110), '1...............', 34, 7, 110, 3, 4); s.pad(s.tr('a', 52, 96, { rev: 85 }), 58, 92, 3, 4); s.mel(s.tr('a', 9, 74), "r/8 | r/8 | r/8 | 1'/1 3'/1 5'/1 1'/5", 0, 1, 84); const d = s.tr('a', 48, 110, { drum: true }); s.drum(d, 38, '5.556...5.556.66', 0, 3); s.drum(d, 36, '7...6...7...6...', 0, 3); s.drum(d, 59, '9...............', 3, 4); s.drum(d, 49, '6...............', 0, 1); s.roll(d, 38, 2, 6, 8, 60, 115); s.roll(s.tr('a', 47, 100), 46, 3, 0, 5, 110, 60, 0.25); return s; },
  lose() { const s = new Song({ bpm: 76, root: 57, scale: 'min', prog: 'i iv V i i', once: true }); s.mel(s.tr('a', 59, 104, { rev: 60 }), "5/3 4/1 3/2 2/2 | 4/3 3/1 2/2 1/2 | 2/2 1#/2 1/2 7#,/2 | 1/2 r/2 1,/3 r/1", 0, 0, 92); s.mel(s.tr('a', 57, 92), "3/8 | 1/8 | 7#,/8 | 1/2 r/2 1,/3 r/1", 0, -1, 84); s.bass(s.tr('a', 58, 108), '1.......5.......', 33, 2.4, 96, 0, 3); s.bass(s.tr('a', 58, 116), '1.......1.......', 33, 2.6, 100, 3, 4); s.pad(s.tr('a', 49, 60, { rev: 80 }), 57, 66, 0, 3); const d = s.tr('a', 48, 92, { drum: true, rev: 70 }); s.drum(d, 36, '6.......5.......', 0, 3); s.drum(d, 36, '........9.......', 3, 4); s.drum(d, 38, '............2.33', 0, 3); return s; },
};
/** the combat layer: same harmony, but now with a budget */
function fight(s, o) {
  const A = o.A ?? THEME_A, B = o.B ?? THEME_B, B2 = o.B2 ?? THEME_B2, lead = o.metal ? 56 : 61;
  s.arp(s.tr('b', 48, 100, { pan: 48, rev: 40 }), o.ost, 38 + 12, 0.42, 96); s.arp(s.tr('b', 42, 84, { pan: 84, rev: 35 }), o.ost, 38, 0.42, 92);
  s.mel(s.tr('b', lead, 118, { pan: 60, rev: 50 }), A, 0, o.brass, 104); s.mel(s.tr('b', 60, 96, { pan: 40, rev: 60 }), A, 0, o.brass - 1, 100); s.mel(s.tr('b', 56, 112, { pan: 70, rev: 55 }), B, 8, 0, 106); s.mel(s.tr('b', 57, 92, { pan: 78, rev: 50 }), B, 8, -1, 104);
  if (B2) s.mel(s.tr('b', 60, 78, { pan: 50, rev: 60 }), "1/8 | 6,/8 | 4/8 | 5/4 7/4 | 1'/8 | 6/8 | 4/8 | 5/8", 16, -1, 98); s.chords(s.tr('b', 61, 92, { rev: 50 }), ['8.....7.....7...', '8.....7.........', '8.....7.....7...', '8.8.8...8.8.8...'], 50, 0.6, 16, 24); s.pad(s.tr('b', 52, 74, { rev: 85 }), 62, 86, 8, 24);
  s.bass(s.tr('b', 58, 88), o.metal ? '1...1...1...5...' : '1.....1.1...5...', 36, 0.9, 104); s.bass(s.tr('b', 43, 74), '1.1.1.1.1.1.1.1.', 36, 0.45, 96);
  if (o.saw) s.bass(s.tr('b', 38, 74, { bank: 12, rev: 10 }), '1.11.1181.11.117', 36, 0.4, 92);
  if (o.guitar) s.mel(s.tr('b', 25, 74, { bank: 8, pan: 88, rev: 70 }), A, 16, -1, 92);
  if (o.metal) { for (const pan of [22, 106]) { const g = s.tr('b', 30, 72, { pan, rev: 15 }); s.each(b => { const [r] = s.ch[b], n = 40 + ((s.root + r - 4 + 12) % 12); [...'9.779.779.779.99'].forEach((c, i) => { if (c !== '.') for (const x of [n, n + 7]) s.n(g, b, i / 2, c === '9' ? 0.75 : 0.4, x, 60 + +c * 6); }); }); } s.mel(s.tr('b', 21, 92, { bank: 8, pan: 64 }), B2, 16, 0, 104, 0.8); }
  if (o.organ) { s.pad(s.tr('b', 19, 74, { rev: 80 }), 55, 92); s.bass(s.tr('b', 19, 64, { rev: 70 }), '1...............', 36, 8, 92); }
  if (o.bells) s.each(b => { const t = s.bl ??= s.tr('b', 14, 86, { rev: 80 }); if (b % 2 === 0) s.n(t, b, 0, 6, 60 + ((s.root + s.ch[b][0]) % 12), 92); });
  const d = s.tr('b', o.kit ?? 48, o.kit ? 100 : 108, { drum: true, rev: o.kit ? 25 : 45 }), tk = s.tr('b', 116, 84, { rev: 50 });
  if (o.kit) { s.drum(d, 36, o.metal ? '8.558.558.558.88' : '9.....7.8.7.....'); s.drum(d, 38, ['....9.......9...', '....9.......9.77'], 0, 24); s.drum(d, o.metal ? 51 : 42, '7.5.6.5.7.5.6.5.'); } else { s.drum(d, 38, ['7.447.445.447.44', '7.447.445.447777']); s.drum(d, 36, '9.....7.8.......'); }
  s.each(b => { const base = 41; [...(b % 4 === 3 ? '9..7..7.9.8.8888' : '9..7..7.9..7....')].forEach((c, i) => { if (c !== '.') s.n(tk, b, i / 2, 0.8, base + (i % 8 === 0 ? 0 : 5), 40 + +c * 9); }); });
  for (const b of o.cymb) s.drum(d, 49, '8...............', b, b + 1); for (const b of [7, 15, 23]) s.roll(d, 38, b, 4, 8, 50, 118); s.bass(s.tr('b', 47, 72, { rev: 55 }), '1.......1.....55', 38, 0.9, 104);
  if (o.sleigh) s.drum(s.tr('b', 0, 74, { drum: true }), 83, '6.4.5.4.6.4.5.4.');
}

/** from 0.1 s after the loop point on the file repeats its own beginning, so the jump back lands on equal samples */
function seam(x, len) { const a = len + Math.round(0.06 * SR), n = Math.round(0.04 * SR); for (let i = a; i < x.length; i++) { const k = Math.min(1, (i - a) / n); x[i] = x[i] * (1 - k) + x[i - len] * k; } return x; }
function render(s, layer) {
  const P = s.parts.filter(p => p.layer === layer); if (!P.length) return;
  const syn = new SpessaSynthProcessor(SR, { eventsEnabled: false }); syn.soundBankManager.addSoundBank(sb, 'gm');
  const evs = [], reps = s.once ? 1 : 3; let ch = 0; const chans = P.map(p => { if (p.drum) return null; if (ch === 9) ch++; return ch++; });
  while (syn.midiChannels.length < 48) syn.createMIDIChannel(); let dc = 0; const drums = P.map(p => (p.drum ? [9, 25, 41][dc++] : null));
  P.forEach((p, i) => { let c = p.drum ? drums[i] : chans[i]; if (!p.drum && (c === 25 || c === 41)) c = 44 + (c === 41 ? 1 : 0); syn.controllerChange(c, 0, p.drum ? 0 : p.bank); syn.programChange(c, p.prog); syn.controllerChange(c, 7, p.vol); syn.controllerChange(c, 10, p.pan); syn.controllerChange(c, 91, p.rev); for (let r = 0; r < reps; r++) for (const [t, d, n, v] of p.ev) { evs.push([t + r * s.len, 1, c, n, v]); evs.push([t + r * s.len + Math.max(0.04, d), 0, c, n]); } });
  evs.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const total = Math.ceil((s.once ? s.len : s.len * 2 + 0.4) * SR), L = new Float32Array(total), R = new Float32Array(total), B = 128; let k = 0;
  for (let i = 0; i < total; i += B) { const t = i / SR; while (k < evs.length && evs[k][0] <= t) { const e = evs[k++]; if (e[1]) syn.noteOn(e[2], e[3], e[4]); else syn.noteOff(e[2], e[3]); } syn.process(L, R, i, Math.min(B, total - i)); }
  return s.once ? [L, R] : [L, R].map(x => seam(x.slice(Math.round((s.len - 0.2) * SR)), Math.round(s.len * SR))); // 0.2 s lead-in, loop, 0.4 s run-out
}
fs.mkdirSync(out, { recursive: true }); const info = {};
for (const [name, f] of Object.entries(songs)) { if (only.length && !only.includes(name)) continue; seed = 17; const s = f(); for (const l of ['a', 'b']) { const a = render(s, l); if (!a) continue; const n = name + (s.parts.some(p => p.layer === 'b') ? '_' + l : ''); fs.writeFileSync(`${out}/${n}.wav`, Buffer.from(audioToWav(a.map(x => x.map(v => v * 0.6)), SR, { normalizeAudio: false }))); let pk = 0; for (const x of a[0]) pk = Math.max(pk, Math.abs(x)); info[n] = s.len; console.log(n, s.len.toFixed(2), 'peak', pk.toFixed(2)); } }
