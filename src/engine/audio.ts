import sprites from './sprites.json';
import lines from './lines.json';
import { save } from '../save';
import { biomes } from '../game/biomes';
import type { Game } from '../game/game';

declare const __AUDIO__: string;
type Clip = [number, number];
interface PlayOpt { x?: number; z?: number; vol?: number; rate?: number }
const URLS = 'audio/', SFX = sprites.sfx as unknown as Record<string, Clip[]>, VOICE = sprites.voice as unknown as Record<string, Clip>, BARKS = sprites.barks as unknown as Record<string, Clip>, LEN = sprites.music as Record<string, number>, LINES = lines as Record<string, string[]>;
/** shortest pause between two starts of the same sound, so forty ants do not become white noise */
const GAP: Record<string, number> = { splat: 0.045, pling: 0.05, bite: 0.09, step: 0.05, crash: 0.06, smash: 0.05, flame: 0.07, boomSmall: 0.05, boom: 0.06, zap: 0.06, thud: 0.06, acid: 0.1, klirr: 0.07, laser: 0.07, staple: 0.06, buzz: 0.4, chirp_krabbler: 0.35, chirp_geraete: 0.4, chirp_zwerge: 0.5, hurt: 0.16, bricks: 0.3, break: 0.06, tick: 0.05 };
/** things worth hearing even when everything else explodes */
const IMPORTANT = new Set(['hurt', 'death', 'reload', 'reloaded', 'codeU', 'codeD', 'codeL', 'codeR', 'codeok', 'codebad', 'alarm', 'objective', 'streak', 'drink', 'pickupBig', 'heart', 'breach', 'roar', 'horn', 'beacon', 'podfall', 'ui', 'buy', 'stamp']);
const WILD = new Set(['step', 'rifle', 'mg', 'tacker', 'turret', 'splat', 'pling', 'bite', 'crash', 'smash', 'boom', 'boomSmall', 'zap']);
const LOW = new Set(['antrag', 'lost', 'streak', 'nachruecker']);
const AMB: Record<string, string> = { garten: 'amb_garten', wueste: 'amb_wind', eis: 'amb_wind', bescherung: 'amb_fire', keller: 'amb_keller', grill: 'amb_fire' };

class Sprite { buf: AudioBuffer | null = null; off = 0; private p: Promise<void> | null = null;
  constructor(private file: string, private rate: number) {}
  load() { return (this.p ??= (async () => { const b = await decode(this.file, this.rate); const d = b.getChannelData(0); const n = Math.min(d.length, b.sampleRate * 0.4); let i = 0; while (i < n && Math.abs(d[i]) < 0.4) i++; this.off = i < n ? i / b.sampleRate : 0.1; this.buf = b; })().catch(() => { this.p = null; })); } }
/** decodes without a running context, so everything can load before the first tap */
async function decode(file: string, rate = 44100): Promise<AudioBuffer> {
  const r = await fetch(`${URLS}${file}.mp3?${__AUDIO__}`); if (!r.ok) throw new Error(file); const a = await r.arrayBuffer(); const O = (window as any).OfflineAudioContext ?? (window as any).webkitOfflineAudioContext; let o: OfflineAudioContext; try { o = new O(1, 1, rate); } catch { o = new O(1, 1, 44100); } return new Promise((ok, no) => { const p = o.decodeAudioData(a, ok, no); p?.catch?.(no); });
}

class AudioEngine {
  ctx: AudioContext | null = null; onCaption: ((t: string, d: number) => void) | null = null;
  private master!: GainNode; private sfxB!: GainNode; private musB!: GainNode; private musF!: BiquadFilterNode; private voxB!: GainNode; private duck!: GainNode; private duckS!: GainNode;
  private sfx = new Sprite('sfx', 44100); private vox = new Sprite('voice', 24000); private brk = new Sprite('barks', 24000);
  private last: Record<string, number> = {}; private live = 0; private L = { x: 0, z: 0 }; private songs = new Map<string, Promise<AudioBuffer>>();
  private cur: { key: string; a: GainNode; b: GainNode | null; out: GainNode; src: AudioBufferSourceNode[] } | null = null; private want = ''; private tension = 0; private loopN: { s: AudioBufferSourceNode; g: GainNode } | null = null; private amb: { s: AudioBufferSourceNode; g: GainNode } | null = null;
  private talkUntil = 0; private queue: string[] = []; private lastLine = ''; private heartT = 0; private seen = 0; private lowT = -99; private barkUntil = 0; private paused = false; private pending: [string, number] | null = null;

  constructor() { document.addEventListener('visibilitychange', () => { if (!this.ctx) return; if (document.hidden) void this.ctx.suspend(); else void this.ctx.resume(); }); }
  /** must run inside a gesture; iOS also needs it again after calls and app switches */
  unlock() {
    if (this.ctx) { if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume(); return; }
    try { const s = (navigator as any).audioSession; if (s) s.type = 'playback'; } catch { /* older Safari */ }
    const C = window.AudioContext ?? (window as any).webkitAudioContext; if (!C) return; const c: AudioContext = (this.ctx = new C({ latencyHint: 'interactive' }));
    const G = (v: number, to: AudioNode) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 8; lim.ratio.value = 9; lim.attack.value = 0.003; lim.release.value = 0.16; lim.connect(c.destination);
    this.master = G(0.95, lim); this.duckS = G(1, this.master); this.sfxB = G(1, this.duckS); this.voxB = G(1.25, this.master); this.duck = G(1, this.master); this.musF = c.createBiquadFilter(); this.musF.type = 'lowpass'; this.musF.frequency.value = 18000; this.musF.connect(this.duck); this.musB = G(1, this.musF); this.volumes();
    const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(); void c.resume(); this.preload(); if (this.pending) { const [n] = this.pending; this.pending = null; this.start(n); }
  }
  preload() { void this.sfx.load(); void this.vox.load(); void this.brk.load(); }
  volumes() { if (!this.ctx) return; const t = this.ctx.currentTime; this.sfxB.gain.setTargetAtTime(save.set.sfx ** 1.5, t, 0.03); this.musB.gain.setTargetAtTime(save.set.music ** 1.5 * 0.85, t, 0.03); this.voxB.gain.setTargetAtTime(1.25 * Math.max(0.35, save.set.sfx ** 1.2), t, 0.03); }
  listener(x: number, z: number, _p?: unknown) { this.L.x = x; this.L.z = z; }

  private clip(sp: Sprite, c: Clip, to: AudioNode, vol: number, rate = 1, pan = 0, loop = false) {
    const x = this.ctx!; const s = x.createBufferSource(); s.buffer = sp.buf; s.playbackRate.value = rate; const g = x.createGain(); g.gain.value = vol; s.connect(g);
    if (pan && x.createStereoPanner) { const p = x.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(to); } else g.connect(to);
    const at = sp.off + c[0]; if (loop) { s.loop = true; s.loopStart = at + 0.05; s.loopEnd = at + c[1] - 0.05; s.start(0, at + 0.05); } else s.start(0, at, c[1]); return { s, g };
  }
  play(name: string, o: PlayOpt = {}) {
    const c = this.ctx, L = SFX[name]; if (!c || !L || !this.sfx.buf || c.state !== 'running') return; if (this.paused && name !== 'ui' && name !== 'loot0') return;
    let vol = o.vol ?? 1, pan = 0; const t = c.currentTime, gap = GAP[name] ?? 0.03, slot = vol < 0.5 ? name + '~' : name; if (t - (this.last[slot] ?? -9) < gap) return; // quiet colleagues must not swallow the shots of the player
    if (o.x !== undefined && o.z !== undefined) { const dx = o.x - this.L.x, dz = o.z - this.L.z, d = Math.hypot(dx, dz * 1.3); vol *= 1 / (1 + (d / (IMPORTANT.has(name) || name.startsWith('boom') ? 26 : 15)) ** 2); pan = Math.max(-0.75, Math.min(0.75, dx / 20)); if (vol < 0.03) return; }
    if (this.live > 26 && !IMPORTANT.has(name) && vol < 0.8) return; this.last[slot] = t; const v = L[(Math.random() * L.length) | 0], w = WILD.has(name);
    const n = this.clip(this.sfx, v, this.sfxB, vol * (w ? 0.85 + Math.random() * 0.25 : 1), (o.rate ?? 1) * (w ? 0.94 + Math.random() * 0.12 : 1), pan); this.live++; n.s.onended = () => { this.live--; n.g.disconnect(); };
  }
  loop(name: string) { if (this.loopN || !this.ctx || !this.sfx.buf) return; const n = this.clip(this.sfx, SFX[name][0], this.sfxB, 0, 1, 0, true); n.g.gain.setTargetAtTime(1, this.ctx.currentTime, 0.03); this.loopN = n; }
  stopLoop() { const n = this.loopN; if (!n || !this.ctx) return; this.loopN = null; n.g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04); n.s.stop(this.ctx.currentTime + 0.25); }

  /** announcer: one line at a time, chatter gives way to orders */
  say(id: string) {
    const L = LINES[id]; if (!L) return; let i = (Math.random() * L.length) | 0; if (`${id}_${i}` === this.lastLine) i = (i + 1) % L.length; const key = `${id}_${i}`, now = this.ctx?.currentTime ?? performance.now() / 1000;
    if (now >= this.talkUntil && !this.queue.length) { this.speak(key); return; } if (LOW.has(id)) return;
    if (this.queue.length) { if (id.startsWith('breach_')) return; this.queue = this.queue.filter(k => !k.startsWith('breach_')).slice(-1); } this.queue.push(key); this.pump();
  }
  private pumpT = 0;
  private pump() { clearTimeout(this.pumpT); const now = this.ctx?.currentTime ?? performance.now() / 1000; this.pumpT = window.setTimeout(() => { if (this.paused) { this.pump(); return; } const k = this.queue.shift(); if (k) this.speak(k); if (this.queue.length) this.pump(); }, Math.max(this.paused ? 0.4 : 0, this.talkUntil - now + 0.15) * 1000); }
  private speak(key: string) {
    const c = this.ctx, k = key.lastIndexOf('_'), text = LINES[key.slice(0, k)][+key.slice(k + 1)], clip = VOICE[key], d = clip?.[1] ?? 2.5; this.lastLine = key; this.onCaption?.(text, d);
    const now = c?.currentTime ?? performance.now() / 1000; this.talkUntil = now + d; if (!c || !save.set.voice || !this.vox.buf || c.state !== 'running') return;
    this.clip(this.vox, clip, this.voxB, 1); for (const [g, v] of [[this.duck, 0.42], [this.duckS, 0.4]] as const) { g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(v, now, 0.06); g.gain.setTargetAtTime(1, now + d - 0.35, 0.22); }
  }
  hush() { clearTimeout(this.pumpT); this.queue = []; this.talkUntil = 0; }
  /** soldiers are seven centimetres tall and sound like it */
  bark(text: string, id: number, x: number, z: number) { const c = this.ctx, k = BARKS[text]; if (!c || !k || !save.set.voice || !this.brk.buf || c.state !== 'running' || c.currentTime < this.barkUntil) return; const dx = x - this.L.x, d = Math.hypot(dx, z - this.L.z); if (d > 20) return; this.barkUntil = c.currentTime + k[1] + 0.3; const busy = c.currentTime < this.talkUntil; this.clip(this.brk, k, this.sfxB, (busy ? 0.45 : 0.95) / (1 + (d / 18) ** 2), [1, 0.9, 1.1, 1.2][id % 4], Math.max(-0.6, Math.min(0.6, dx / 22))); }

  // ------------------------------------------------------------ music
  private song(f: string) { let p = this.songs.get(f); if (!p) { p = decode(f); this.songs.set(f, p); p.catch(() => this.songs.delete(f)); } return p; }
  music(kind: 'menu' | 'drop' | 'mission' | 'win' | 'lose', biome?: string) { const key = kind === 'mission' ? biomes[biome!]?.music ?? 'garten' : kind; if (kind === 'mission') this.ambience(key); else if (kind !== 'drop') this.ambience(''); if (!this.ctx) { this.pending = [key, 0]; return; } this.start(key); }
  private async start(key: string) {
    const c = this.ctx!; this.want = key; if (this.cur?.key === key && LEN[key]) return; const loop = key in LEN, two = loop && key !== 'menu';
    if (two) for (const k of [...this.songs.keys()]) if (!k.startsWith(key) && k !== 'menu' && !['drop', 'win', 'lose'].includes(k)) this.songs.delete(k); // decoded audio is large, keep one biome
    let A: AudioBuffer, B: AudioBuffer | null = null; try { [A, B] = await Promise.all([this.song(two ? key + '_a' : key), two ? this.song(key + '_b') : Promise.resolve(null)]); } catch { return; } if (this.want !== key || (this.cur?.key === key && loop)) return;
    const t = c.currentTime + 0.03, old = this.cur, sting = old && !(old.key in LEN) && old.key === 'drop'; if (old) { old.out.gain.cancelScheduledValues(t); old.out.gain.setTargetAtTime(0, t + (sting ? 2.2 : 0), sting ? 1.1 : key === 'drop' ? 0.12 : 0.4); for (const s of old.src) try { s.stop(t + (sting ? 7 : 2.5)); } catch { /* already over */ } }
    const out = c.createGain(); out.gain.value = loop ? 0 : 1; if (loop) out.gain.setTargetAtTime(1, t + (sting ? 1.6 : 0), sting ? 1.4 : 0.5); out.connect(this.musB); const src: AudioBufferSourceNode[] = []; const mk = (b: AudioBuffer, v: number) => { const s = c.createBufferSource(), g = c.createGain(); g.gain.value = v; s.buffer = b; if (loop) { s.loop = true; s.loopStart = 0.12; s.loopEnd = 0.12 + LEN[key]; } s.connect(g); g.connect(out); s.start(t, loop ? 0.12 : 0); src.push(s); return g; };
    this.tension = 0; const a = mk(A, 1), b = B ? mk(B, 0) : null; this.cur = { key, a, b, out, src }; src[0].onended = () => out.disconnect();
  }
  private async ambience(key: string) { const c = this.ctx; if (this.amb && c) { this.amb.g.gain.setTargetAtTime(0, c.currentTime, 0.4); this.amb.s.stop(c.currentTime + 2); this.amb = null; } const n = AMB[key]; if (!n || !c) return; await this.sfx.load(); if (this.amb || !this.sfx.buf) return; this.amb = this.clip(this.sfx, SFX[n][0], this.sfxB, 0, 1, 0, true); this.amb.g.gain.setTargetAtTime(1, c.currentTime, 1.5); }
  /** called every frame with 0..1: how much is going on */
  intensity(v: number, g: Game) {
    const c = this.ctx, u = this.cur; if (!c) return; const dt = Math.min(0.1, c.currentTime - this.seen); this.seen = c.currentTime; const k = 1 - Math.exp(-dt * (v > this.tension ? 3 : 0.35)); this.tension += (v - this.tension) * k; if (u?.b) { const f = Math.min(1, Math.max(0, (this.tension - 0.12) / 0.4)); u.b.gain.setTargetAtTime(f, c.currentTime, 0.1); u.a.gain.setTargetAtTime(1 - f * 0.55, c.currentTime, 0.1); }
    const p = g.player, low = p.mode !== 'dead' && p.mode !== 'pod' && p.hp < p.maxHp * 0.3; if (low && c.currentTime > this.heartT) { this.heartT = c.currentTime + 0.85; this.play('heart'); if (p.stims > 0 && c.currentTime - this.lowT > 40) { this.lowT = c.currentTime; this.say('low'); } } this.musF.frequency.setTargetAtTime(low ? 1800 : p.mode === 'dead' ? 500 : 18000, c.currentTime, 0.2);
  }
  pause(on: boolean) { this.paused = on; if (!this.ctx) return; const t = this.ctx.currentTime; if (on) this.stopLoop(); this.musF.frequency.setTargetAtTime(on ? 420 : 18000, t, 0.12); }
  stats() { return { state: this.ctx?.state, sfx: !!this.sfx.buf, vox: !!this.vox.buf, brk: !!this.brk.buf, off: [this.sfx.off, this.vox.off, this.brk.off], live: this.live, cur: this.cur?.key, tension: this.tension }; }
}
export const audio = new AudioEngine();
