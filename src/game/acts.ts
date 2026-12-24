import type * as THREE from 'three';
import { audio } from '../engine/audio';
import { S } from '../engine/fx';
import type { Game } from './game';
import type { Enemy, Soldier } from './types';

/** Things the big people do. Every planet has one, and it hits both sides. */
interface Def { name: string; obj: string; kind: 'lane' | 'fall' | 'slam'; r: number; cause: string; bye: string; note: string }
const defs: Record<string, Def> = {
  garten: { name: 'HERR KRAUSE MÄHT', obj: 'mower', kind: 'lane', r: 4, cause: 'maeher', bye: 'Kante schneidet er morgen.', note: 'Herr Krause' },
  sandkasten: { name: 'DIE KATZE MUSS MAL', obj: 'paw', kind: 'slam', r: 4.6, cause: 'pfote', bye: 'Die Katze ist fertig. Bitte dort nicht graben.', note: 'Die Katze' },
  gefrierfach: { name: 'JEMAND HAT HUNGER', obj: 'hand', kind: 'slam', r: 4.8, cause: 'hand', bye: 'Es wurden dann doch Nudeln.', note: 'Der nächtliche Hunger' },
  bescherung: { name: 'DER BAUM KIPPT', obj: 'xmastree', kind: 'fall', r: 4, cause: 'baum', bye: 'Der Onkel sagt, er stand gerade.', note: 'Der Weihnachtsbaum' },
  keller: { name: 'KEGELABEND', obj: 'bowling', kind: 'lane', r: 3, cause: 'kugel', bye: 'Bahn zwei ist jetzt frei.', note: 'Der Kegelverein' },
  grillplatz: { name: 'DER GRILLMEISTER WENDET', obj: 'spatula', kind: 'slam', r: 5, cause: 'wender', bye: 'Von beiden Seiten durch.', note: 'Der Grillmeister' },
};
const WARN = 3.2, HALF = 58, V = 32, LEN = 23;

export class Act {
  d: Def; private t = 0; private o: THREE.Object3D; private hit = new Set<number>(); private nests = new Set<unknown>(); private n = 0; private kills = 0; private done = false; private near = false; private t0 = 0;
  constructor(private g: Game, private x: number, private z: number, private a: number) {
    this.d = defs[g.b.id]; this.o = g.obj(this.d.obj); this.o.rotation.order = 'YXZ'; this.o.rotation.y = a; this.o.visible = false; g.scene.add(this.o);
    if (this.d.kind === 'fall') { this.x -= Math.sin(a) * LEN * 0.55; this.z -= Math.cos(a) * LEN * 0.55; }
    g.hud.alarm(this.d.name); audio.play('horn'); audio.say('act_' + g.b.id);
  }
  /** everything within r of the line from a to b, each only once */
  private crush(x0: number, z0: number, x1: number, z1: number) {
    const g = this.g, r = this.d.r, dx = x1 - x0, dz = z1 - z0, L = dx * dx + dz * dz || 1;
    const at = (x: number, z: number) => { const k = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L)); return { x: x0 + dx * k, z: z0 + dz * k }; };
    const off = (q: { x: number; z: number }) => { const c = at(q.x, q.z); return { ...c, d: Math.hypot(q.x - c.x, q.z - c.z) }; };
    for (const e of g.enemies as Enemy[]) { if (e.dead || e.y > 4 || this.hit.has(e.id)) continue; const c = off(e); if (c.d > r + e.def.r * 0.6) continue; this.hit.add(e.id); const l = c.d || 1; g.damageEnemy(e, e.def.boss ? 420 : 2600, 9, (e.x - c.x) / l, (e.z - c.z) / l, 12, g.player, true); if (e.dead) this.kills++; }
    for (const s of g.soldiers as Soldier[]) { if (s.mode === 'pod' || s.mode === 'gone' || s.inv > 0 || this.hit.has(-1 - s.id)) continue; const c = off(s); if (c.d > r) continue; this.hit.add(-1 - s.id); const live = s.mode !== 'dead'; g.hurt(s, 74, this.d.cause); g.launch(s, c.x, c.z, 11); if (s === g.player && (g.code || g.dialOpen)) { g.code = null; g.dialOpen = false; g.dialReset(); } if (live && (s.mode as string) === 'dead') this.kills++; }
    const m = { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }; for (const p of [...g.world.near(m.x, m.z, r + Math.sqrt(L) / 2 + 2)]) if (p.s > 0.01 && Math.hypot(p.x, p.z) < 46 && off(p).d < r) g.breakProp(p);
    for (const n of g.nests) if (n.alive && off(n).d < r && !this.nests.has(n)) { this.nests.add(n); if (--n.hp <= 0) g.closeNest(n, g.player); }
  }
  private boom(x: number, z: number, k: number) { const g = this.g, y = g.world.y(x, z), d = Math.hypot(x - g.player.x, z - g.player.z); g.shake(k * Math.max(0.25, 1 - d / 40)); g.fx.dust(x, z, 26, 9, 2.4); g.fx.p(x, y + 0.4, z, { life: 0.6, s0: 4, s1: 20, c: 0xffe8c0, glow: 0.8, add: true, k: S.RING }); audio.play('slam', { x, z }); }
  /** true once it is over */
  update(dt: number): boolean {
    const g = this.g, { d, o, a } = this, sx = Math.sin(a), sz = Math.cos(a); if (g.mission.focus) return false; this.t += dt; const t = this.t, p = g.player;
    const lane = (from: number, to: number) => { for (let k = from; k <= to; k += d.r * 1.15) { const x = this.x + sx * k, z = this.z + sz * k; if (Math.hypot(x - p.x, z - p.z) < 24 && Math.hypot(x, z) < 50) g.fx.mark(x, z, d.r, 0xff5030, Math.min(1, t / WARN), 0.55 + 0.9 * Math.max(0, Math.sin(t * 7 - k * 0.22)) ** 4); } };
    if (d.kind === 'lane') {
      if (t < WARN) { lane(-HALF, HALF); if (t > WARN - 1.2) g.shake(0.1 + (t - WARN + 1.2) * 0.12); return false; }
      const k0 = -HALF + (t - dt - WARN) * V, k = k0 + dt * V, x = this.x + sx * k, z = this.z + sz * k, y = g.world.y(x, z); if (!o.visible) { o.visible = true; audio.play(d.obj === 'mower' ? 'bus' : 'roll', { x: p.x, z: p.z }); } o.position.set(x, y + (d.obj === 'bowling' ? 2.9 : 0), z);
      if (d.obj === 'bowling') o.rotation.x = k / 2.9; else { o.rotation.z = Math.sin(t * 50) * 0.015; if (Math.hypot(x - p.x, z - p.z) < 30) g.fx.chunk(x + sz * 4, y + 1.6, z - sx * 4, 2, g.b.grass.tip, 0.16, 8); } g.fx.dust(x, z, 1, 4, 1.8);
      if (!this.near && Math.hypot(x - p.x, z - p.z) < 16) { this.near = true; audio.play('charge', { x, z }); } const q = Math.hypot(x - p.x, z - p.z); if (q < 20) g.shake(0.25 * (1 - q / 20) + 0.1);
      this.crush(this.x + sx * k0, this.z + sz * k0, x, z); if (k > HALF) return this.end(); return false;
    }
    if (d.kind === 'fall') {
      const y = g.world.y(this.x, this.z); o.visible = true; o.position.set(this.x, y, this.z); if (t < WARN) { lane(d.r * 0.6, LEN); const u = Math.max(0, (t - WARN + 1.3) / 1.3); o.rotation.x = Math.sin(t * 5) * 0.03 * (1 - u) + u * u * u * 1.5; if (!this.near && u > 0) { this.near = true; audio.play('whistle', { x: p.x, z: p.z, rate: 0.7 }); } return false; }
      if (!this.n) { this.n = 1; o.rotation.x = 1.5; const e = { x: this.x + sx * LEN, z: this.z + sz * LEN }; this.crush(this.x + sx * 2, this.z + sz * 2, e.x, e.z); for (let i = 1; i < 6; i++) { const k = i * LEN / 6; this.boom(this.x + sx * k, this.z + sz * k, 0.5); g.later(0.1 * i, () => { const x = this.x + sx * k, z = this.z + sz * k; g.fx.chunk(x, y + 1.5, z, 7, [0xd9342b, 0xf2c230, 0x3a6ad0][i % 3], 0.3, 9); audio.play('klirr', { x, z, vol: 0.6 }); }); } g.shake(1); audio.play('crash', { x: p.x, z: p.z }); g.fx.chunk(this.x + sx * 12, y + 2, this.z + sz * 12, 24, 0x2f7a43, 0.25, 9); }
      if (t > WARN + 2.6) o.position.y = y - (t - WARN - 2.6) * 5; return t > WARN + 4 ? this.end() : false;
    }
    // slam: three times, each where the crowd is
    const T = this.n ? 2.1 : 2.8, P = T + 1.4, u = t - this.t0; if (this.n > 2) return this.end();
    if (!this.done && u < 0.05) { this.done = true; const c = this.n ? this.crowd() : { x: p.x, z: p.z }; this.x = c.x; this.z = c.z; o.visible = false; }
    const y = g.world.y(this.x, this.z); if (u < T) { g.fx.mark(this.x, this.z, d.r, 0xff5030, u / T, 1.1); g.fx.p(this.x, y + 0.25, this.z, { life: 0.05, s0: 3 + 7 * u / T, c: 0x06050a, a: 0.6 * u / T, k: S.DOT }); }
    if (u > T - 0.3) { o.visible = true; o.position.set(this.x, y + (u < T ? (T - u) * 110 : u > T + 0.55 ? (u - T - 0.55) ** 2 * 45 : 0), this.z); }
    if (u >= T && this.done) { this.done = false; this.hit.clear(); this.crush(this.x, this.z, this.x + 0.01, this.z); this.boom(this.x, this.z, 0.9); g.fx.decal(this.x, this.z, d.r * 1.8, 0x0a0806, 0.55); }
    if (u > P) { this.n++; this.t0 = t; this.done = false; } return false;
  }
  private crowd() { const g = this.g, p = g.player; let b = { x: p.x, z: p.z }, m = 2; for (const e of g.enemies) { if (e.dead || Math.hypot(e.x - p.x, e.z - p.z) > 15) continue; const n = g.enemies.filter(q => !q.dead && Math.hypot(q.x - e.x, q.z - e.z) < 4).length; if (n > m) { m = n; b = { x: e.x, z: e.z }; } } return b; }
  private end() { this.o.removeFromParent(); const g = this.g; if (this.kills > 3) { g.note(4 + this.kills * 0.08, `${this.d.note} erledigt ${this.kills} Vorgänge. Ohne Antrag.`); if (g.phase === 'play' && !g.dialOpen) g.hud.toast(`${this.kills} erledigt`, this.d.bye, 'streak'); } return true; }
}
