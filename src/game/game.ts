import * as THREE from 'three';
import type { Renderer } from '../engine/render';
import { Fx, S } from '../engine/fx';
import { audio } from '../engine/audio';
import { Batch, toyMaterial } from '../gfx/material';
import { withLod } from '../gfx/build';
import { enemyModels, rnd, dungBall } from '../gfx/models';
import { objGeo } from '../gfx/objects';
import { battery } from '../gfx/props';
import { Trooper } from '../gfx/trooper';
import { biomes, type Biome } from './biomes';
import { World, clamp, RADIUS, type Site } from './world';
import { weapons, strats, enemies as EDEF, factions, difficulties, capes, suits, perks as PERKS, type Perk, type Strat, guestOf, type EnemyDef, type Faction } from './data';
import type { Soldier, Enemy, Bullet, Thrown, Strike, Turret, Pickup, Nest, Pod, MissionCfg, Intent, Result, Weap, Note, Slot } from './types';
import { Act } from './acts';
import { barks, barkOf, newName, obits, deathBy, pickOne } from './text';
import { thinkEnemy } from './enemies';
import { Missions } from './missions';
import { runStrike, updateTurret, spawnTurret } from './strikes';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
export const angDiff = (a: number, b: number) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };
export const rr = (a: number, b: number) => a + Math.random() * (b - a);
export const turnTo = (a: number, b: number, k: number) => { const d = angDiff(b, a); return Math.abs(d) < k ? b : a + Math.sign(d) * k; };

export interface HudEvents {
  /** where the next throw would land, drawn and cleared by the game */
  aim: { x: number; z: number; r: number; c: number } | null;
  toast(t: string, sub?: string, kind?: string): void;
  bark(s: Soldier, t: string): void;
  obit(name: string, line: string, cause?: string): void;
  alarm(t: string): void;
  shake(ms: number): void;
  end(r: Result): void;
}

export class Game {
  scene = new THREE.Group(); world: World; b: Biome; fx: Fx; time = 0; phase: 'drop' | 'play' | 'leave' | 'over' = 'drop'; phaseT = 0;
  soldiers: Soldier[] = []; player!: Soldier; enemies: Enemy[] = []; bullets: Bullet[] = []; thrown: Thrown[] = []; strikes: Strike[] = []; turrets: Turret[] = []; pickups: Pickup[] = []; nests: Nest[] = []; pods: Pod[] = []; mines: { x: number; z: number; c: number }[] = [];
  mission: Missions; mul: number; maxEnemies: number;
  private eb = new Map<string, Batch>(); private ob = new Map<string, Batch>(); plain: { mat: THREE.Material; depth: THREE.Material };
  /** the folder: requests found on the ground, each good for one throw */
  slots: (Slot | null)[] = [null, null, null]; private lockT = [0, 0, 0];
  /** until then nothing in the folder gets used up */
  freeT = 0;
  /** what was learned in this mission, how full the bar is, and three cards while the game waits for an answer */
  perks: Record<string, number> = {}; xp = 0; level = 0; corks = 0; choice: Perk[] | null = null; private due = 0;
  /** a different weapon within reach */
  offer: Pickup | null = null; private giftT = 0; private nadeT = 0; private idleT = 0; private fullT = 0;
  lives: number; intent: Intent = { mx: 0, mz: 0, aiming: false, ax: 0, az: 1, fire: false, autoAim: false };
  cam = { x: 0, z: 0, zoom: 1, lx: 0, lz: 0, shake: 0, tilt: 0, cine: 0 }; hit = 0; slow = 0; target: Enemy | null = null; combat = 0;
  stats = { kills: 0, deaths: 0, shots: 0, hits: 0, ff: 0, nests: 0, strats: 0, dead: [] as string[] };
  patrolT = 14; breachT = 45; private flowT = 0; private eid = 1; r: () => number; streak = 0; streakT = 0; ended = false; log: Note[] = []; private running: Strike | null = null; private alarmAt = -99; private ev = 0; private evAt = rr(50, 85); private evKills = 0; private callT = 30; private beamOn = false; spawn!: Site; lastHurt = ''; bossE: Enemy | null = null; steerPod: Pod | null = null; night = 0; grav = 1; blastMul = 1; private goldT = Math.random() < 0.55 ? rr(35, 110) : 0; private perfT = 0; onKill?: (e: Enemy) => void; private sepI = 0; loopWind: any = null; frozenAll = false;

  constructor(public R: Renderer, fx: Fx, public cfg: MissionCfg, public hud: HudEvents) {
    this.fx = fx; this.b = biomes[cfg.planet.biome]; this.r = rnd(cfg.seed); const d = difficulties[cfg.diff - 1]; this.mul = cfg.training ? 0.4 : d.mul * (cfg.bots === 0 ? 0.65 : cfg.bots === 1 ? 0.85 : 1) * (cfg.twist === 'zahltag' ? 1.15 : 1); this.grav = cfg.twist === 'schwerkraft' ? 0.42 : 1; this.blastMul = cfg.twist === 'haftung' ? 1.4 : 1;
    this.maxEnemies = Math.round(clamp(16 + this.mul * 13, 18, 52)); this.lives = cfg.training ? 9 : cfg.bots === 0 ? 6 : 4;
    const t = toyMaterial(false); this.plain = { mat: t.mat, depth: t.depth };
    this.mission = new Missions(this); const { sites, roads } = this.mission.layout();
    this.spawn = sites[0]; this.world = new World(R, this.b, cfg.seed, sites, roads); fx.reset(this.world); R.scene.add(this.scene);
    if (cfg.twist === 'ausflug') { this.guest = guestOf(cfg.planet, cfg.type); for (const [k] of factions[this.guest].swarm) this.batch(k); }
    this.mission.build();
    this.breachT = this.mission.type === 'boss' ? 60 : 48;
    if (!cfg.training) this.slots[0] = { s: strats.ordnungsruf, n: cfg.twist === 'amtshilfe' ? 2 : 1 };
    this.player = this.makeSoldier(false, 0); for (let i = 0; i < cfg.bots; i++) this.makeSoldier(true, i + 1);
    this.soldiers.forEach((s, i) => { const a = i * 2.3; this.dropPod(this.spawn.x + (i ? Math.cos(a) * 3.4 : 0), this.spawn.z + (i ? Math.sin(a) * 3.4 : 0), s, 84 + i * 13); });
    this.cam.x = this.spawn.x; this.cam.z = this.spawn.z; this.cam.zoom = 1; this.cam.cine = 1;
    // ambient wildlife near objectives
    if (!cfg.training) for (const s of sites.slice(1)) if (s.tag !== 'extract') { const n = Math.round(1.5 + this.mul * 1.4); for (let i = 0; i < n; i++) this.spawnEnemy(this.rollEnemy(), s.x + rr(-6, 6), s.z + rr(-6, 6), false); }
    // warm the shader cache for this faction so the first contact does not hitch
    for (const [k] of factions[cfg.planet.faction].swarm) this.batch(k);
  }

  // ------------------------------------------------------------ soldiers
  makeSoldier(bot: boolean, i: number): Soldier {
    const L = this.cfg.loadout, suit = suits.find(s => s.id === L.suit) ?? suits[0], cape = capes.find(c => c.id === L.cape) ?? capes[0];
    const skin = bot ? { ...suits[0], cap: [0x2a7ad4, 0xe0a82a, 0x8a4ac8][(i - 1) % 3], capMark: 0xf4efe0 } : suit, cp = bot ? capes[1 + (i % 2)] : cape;
    const s: Soldier = { id: i, name: newName(), bot, x: this.spawn.x, z: this.spawn.z, y: 0, vx: 0, vz: 0, face: 0, aim: 0, mx: 0, mz: 0, hp: 100, maxHp: bot ? 120 : 100, stims: 0, nades: 0, weaps: [], cur: 0, cool: 0, reload: 0, reloadMax: 1, firing: false, mode: 'pod', mt: 0, kvx: 0, kvz: 0, vy: 0, inv: 0, drink: 0, throwT: 0, burn: 0, slow: 0, hookT: 0, carry: false, tr: new Trooper(skin, cp).addTo(this.scene), respawn: 0, barkT: rr(4, 12), think: 0, tgt: null, ox: 0, oz: 0, step: 0, diveCd: 0, hurtT: 0, skill: 0, stuck: 0, lastKill: 0, since: 0 };
    s.tr.visible = false; this.equip(s, bot ? null : this.cfg.gun); this.soldiers.push(s); return s;
  }
  equip(s: Soldier, gun?: { id: string; lvl: number } | null) { s.hp = s.maxHp; s.stims = s.bot ? 2 : 3; s.nades = s.bot ? 1 : this.nadeCap; const id = s.bot ? ['dienst', 'tacker', 'familie'][(s.id + this.cfg.seed) % 3] : gun && weapons[gun.id] ? gun.id : 'dienst'; s.weaps = [this.weap(id, gun?.lvl ?? 1)]; s.cur = 0; s.weaps[0].mag = this.magOf(s); s.reload = 0; s.carry = false; s.tr.setGun(weapons[id].model); }
  weap(id: string, lvl = 1): Weap { const d = weapons[id]; return { def: d, mag: d.mag, lvl }; }
  has(id: string) { return this.perks[id] ?? 0; }
  get nadeCap() { return 4 + this.has('granaten'); }
  magOf(s: Soldier) { const m = s.weaps[s.cur].def.mag; return s.bot ? m : Math.ceil(m * (1 + 0.3 * this.has('magazin'))); }

  // ------------------------------------------------------------ things found on the way
  put(kind: Pickup['kind'], x: number, z: number, o: Partial<Pickup> = {}) { const q: Pickup = { kind, x, z, y: 1, vy: 7, vx: rr(-2, 2), vz: rr(0.5, 2.5), t: 300, val: 0, delay: 0.5, ...o }; this.pickups.push(q); return q; }
  /** a request nobody has filed yet, rather one that is not in the folder already */
  rollStrat(): Strat { const l = Object.values(strats).filter(s => s.rank <= this.cfg.rank).map(s => ({ s, w: s.w * (this.slots.some(q => q?.s === s) ? 0.3 : 1) })); let t = l.reduce((a, c) => a + c.w, 0) * Math.random(); for (const c of l) if ((t -= c.w) <= 0) return c.s; return l[0].s; }
  dropStrat(x: number, z: number, s = this.rollStrat()) { this.giftT = 0; return this.put('antrag', x, z, { s, val: this.cfg.twist === 'amtshilfe' ? 2 : 1 }); }
  /** more of the same makes it better, so the weapon in hand comes up more often */
  dropGun(x: number, z: number) { const c = this.player.weaps[0], same = c.def.id !== 'dienst' && c.lvl < 3 && Math.random() < 0.4, l = Object.values(weapons).filter(w => w.id !== 'dienst' && w.rank <= this.cfg.rank && w.id !== c.def.id); return this.put('weapon', x, z, { w: this.weap(same ? c.def.id : pickOne(l).id) }); }
  /** into the folder: next to its twin or into a free slot */
  stow(s: Strat, n: number) { const same = this.slots.find(q => q?.s === s && q.n < 3); if (same) { same.n = Math.min(3, same.n + n); return true; } const i = this.slots.indexOf(null); if (i < 0) return false; this.slots[i] = { s, n }; return true; }
  takeGun(q: Pickup) {
    const p = this.player, c = p.weaps[0], w = q.w!; if (c.def.id === w.def.id) { c.lvl = Math.min(3, c.lvl + w.lvl); c.mag = this.magOf(p); this.hud.toast(`${c.def.name} ${'I'.repeat(c.lvl)}`, c.lvl > 2 ? 'Mehr gibt das Handbuch nicht her' : 'Zwei halbe Waffen ergeben eine bessere', 'good'); }
    else { if (c.def.id !== 'dienst') this.put('weapon', p.x, p.z, { w: c, vx: 3, vz: 1, vy: 5, y: 0.5, delay: 1.5 }); p.weaps = [w]; w.mag = this.magOf(p); p.tr.setGun(w.def.model); this.hud.toast(`${w.def.name}${w.lvl > 1 ? ' ' + 'I'.repeat(w.lvl) : ''}`, w.def.desc, 'good'); }
    p.reload = 0; p.cool = 0.2; audio.play('pickupBig'); q.obj?.removeFromParent(); const i = this.pickups.indexOf(q); if (i >= 0) this.pickups.splice(i, 1); if (this.offer === q) this.offer = null;
  }
  get need() { return 14 + this.level * 15; }
  private gain(v: number) { this.corks += v; this.xp += v; while (this.xp >= this.need) { this.xp -= this.need; this.level++; this.due++; } }
  /** the war waits while somebody reads three cards */
  private promote() {
    const p = this.player; if (!this.due || this.choice || this.phase !== 'play' || p.mode !== 'ok' || this.mission.focus) return; const k = p.weaps[0].def.kind, l = PERKS.filter(q => this.has(q.id) < q.max && !(q.id === 'durchschlag' && k !== 'bullet') && !(q.id === 'brand' && (k === 'flame' || k === 'beam')) && !(q.id === 'kollege' && !this.cfg.bots)); this.due--; if (!l.length) return;
    this.choice = []; while (this.choice.length < 3 && l.length) this.choice.push(l.splice((Math.random() * l.length) | 0, 1)[0]); audio.stopLoop(); audio.play('streak'); if (this.level % 3 === 1) audio.say('fortb');
  }
  choose(i: number) {
    const k = this.choice?.[i], p = this.player; if (!k) return; this.choice = null; this.perks[k.id] = this.has(k.id) + 1; p.inv = Math.max(p.inv, 1.2); audio.play('buy');
    if (k.id === 'panzer') p.maxHp += 30; if (k.id === 'kurze') p.stims += 2; if (k.id === 'granaten') p.nades = this.nadeCap; if (k.id === 'kollege') for (const s of this.soldiers) if (s.bot) s.skill++; if (k.id === 'magazin') { p.reload = 0; p.weaps[0].mag = this.magOf(p); } p.hp = Math.min(p.maxHp, p.hp + (k.id === 'panzer' ? 60 : 25));
    this.fx.p(p.x, this.world.y(p.x, p.z) + 0.3, p.z, { life: 0.6, s0: 1, s1: 9, c: 0xffd060, glow: 1.6, add: true, k: S.RING });
  }
  get alive() { return this.soldiers.filter(s => s.mode !== 'dead' && s.mode !== 'gone' && s.mode !== 'pod'); }
  feats = new Set<string>();
  /** second faction on a works outing */
  /** something the big people do, see acts.ts */
  private act: Act | null = null; private actT = rr(38, 56);
  private guest: Faction | null = null;
  private only: Faction | null = null;
  note(w: number, s: string) { this.log.push({ t: this.time, w, s }); }
  bark(s: Soldier, k: keyof typeof barks | string, force = false) { if (!force && (s.barkT > 0 || Math.random() < 0.35)) return; s.barkT = rr(5, 10); this.hud.bark(s, barkOf(k)); }

  dropPod(x: number, z: number, who: Soldier | null, h = 42, strat?: Strat) {
    const p = { x, z }; this.world.collide(p, 1); const obj = this.obj(who ? 'pod' : 'hellpod'); this.scene.add(obj);
    const pod: Pod = { x: p.x, z: p.z, y: h, vy: -30, who, strat, obj, landed: 0, steer: !!who && !who.bot, smokeT: 0 }; this.pods.push(pod); if (who) { who.mode = 'pod'; who.tr.visible = false; if (!who.bot) this.steerPod = pod; } audio.play('podfall', { x: p.x, z: p.z }); return pod;
  }
  obj(k: string): THREE.Mesh { const m = new THREE.Mesh(k === 'battery' ? batGeo() : objGeo(k), this.plain.mat); (m as any).customDepthMaterial = this.plain.depth; m.castShadow = m.receiveShadow = true; return m; }

  private updatePods(dt: number) {
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const p = this.pods[i], gy = this.world.y(p.x, p.z);
      if (!p.landed) {
        if (p.steer && p.y > 4) { const q = { x: p.x + this.intent.mx * 9 * dt, z: p.z + this.intent.mz * 9 * dt }; this.world.collide(q, 0.9); p.x = q.x; p.z = q.z; }
        p.y += p.vy * dt; p.smokeT -= dt; if (p.smokeT <= 0) { p.smokeT = 0.03; this.fx.p(p.x, p.y + 2.6, p.z, { v: [rr(-1, 1), 6, rr(-1, 1)], life: 0.5, s0: 1.2, s1: 0.3, c: 0xffc060, c1: 0xff5010, glow: 3, add: true, k: S.FLAME }); this.fx.p(p.x, p.y + 3.4, p.z, { life: 0.9, s0: 0.8, s1: 2.4, c: 0xd8d0c8, a: 0.4, k: S.SMOKE }); }
        this.fx.mark(p.x, p.z, p.who ? 2.6 : 2.0, p.who ? 0xff8030 : 0x58b8ff, clamp(1 - p.y / 42, 0, 1));
        if (p.y <= gy) {
          p.y = gy; p.landed = 0.0001; const was = p.who && !p.who.bot ? this.enemies.filter(e => !e.dead) : []; this.explode(p.x, p.z, p.who ? 3.4 : 2.2, p.who ? 420 : 260, p.who, { soft: true, quiet: false, cause: 'nade', immune: p.who }); audio.play('podland', { x: p.x, z: p.z }); this.shake(0.5); if (p.who && !p.who.bot) this.steerPod = null; const sq = was.filter(e => e.dead), fat = was.find(e => e.def.cost >= 6 && e.y < 2 && Math.hypot(e.x - p.x, e.z - p.z) < 3 + e.def.r); if (fat || sq.length > 2) { this.feats.add('pod'); this.note(4, `Punktlandung: Dose trifft ${fat ? fat.def.name : sq.length + ' Gegner'}.`); this.hud.toast('Punktlandung', fat ? `${fat.def.name} ${fat.dead ? 'wurde zugestellt' : 'hat jetzt eine Dose auf dem Kopf'}` : `${sq.length} Gegner unter einer Dose`, 'streak'); audio.play('streak'); }
          if (p.who) { const l = this.obj('podlid'); l.position.set(p.x, gy + 2.3, p.z); this.scene.add(l); p.lid = l; }
        }
        p.obj.position.set(p.x, p.y, p.z); p.obj.rotation.y += dt * 2;
      } else {
        const t0 = p.landed; p.landed += dt; const t = p.landed;
        if (p.lid) { const u = t - 0.35; if (u > 0) { p.lid.position.set(p.x + u * 3, gy + 2.3 + u * 11 - u * u * 12, p.z - u * 2.4); p.lid.rotation.set(u * 9, u * 3, u * 4); if (p.lid.position.y < this.world.y(p.lid.position.x, p.lid.position.z)) { p.lid.removeFromParent(); p.lid = undefined; this.fx.dust(p.x + u * 3, p.z - u * 2, 3); } } }
        if (p.who && t0 < 0.45 && t >= 0.45) { const s = p.who; s.mode = 'ok'; s.since = this.time; s.x = p.x; s.z = p.z; s.y = 2.4; s.vy = 5.5; s.inv = 2.2; s.tr.visible = true; s.face = s.aim = Math.atan2(-p.x, -p.z); s.kvx = Math.sin(s.face) * 3.5; s.kvz = Math.cos(s.face) * 3.5; audio.play('lid', { x: p.x, z: p.z }); this.bark(s, 'spawn', this.time > 8 || s.bot); if (!s.bot && this.phase === 'drop') { this.phase = 'play'; this.mission.begin(); } }
        if (!p.who && t0 < 0.5 && t >= 0.5 && p.strat) { const s = p.strat; if (s.id === 'brotzeit') this.pickups.push({ kind: 'schnaps', x: p.x, z: p.z, y: 0, vy: 0, vx: 0, vz: 0, t: 999, val: 5, obj: (() => { const o = this.obj('lunchbox'); this.scene.add(o); return o; })(), delay: 0 }); else spawnTurret(this, s.id as any, p.x, p.z); }
        const sink = p.who ? 1.9 : 0.7; if (t > sink) p.obj.position.y = gy - (t - sink) * 1.6; if (t > sink + 2) { p.obj.removeFromParent(); p.lid?.removeFromParent(); this.pods.splice(i, 1); }
      }
    }
  }

  hurt(s: Soldier, dmg: number, cause: string, from?: Soldier | null) {
    if (s.mode === 'dead' || s.mode === 'pod' || s.mode === 'gone' || s.inv > 0 || this.phase === 'leave' || this.phase === 'over') return;
    if (s.mode === 'dive') dmg *= 0.35; if (!s.bot) { dmg *= [0.72, 0.86, 0.94, 1, 1.1, 1.2, 1.3][this.cfg.diff - 1]; if (this.cfg.training) dmg *= 0.4; } else dmg *= 0.6;
    s.hp -= dmg; s.hurtT = 1; s.tr.state.value.y = 0.45;
    if (!s.bot) { this.hit = Math.min(1, this.hit + dmg / 60); this.hud.shake(dmg > 15 ? 60 : 20); if (cause !== 'hazard') audio.play('hurt', { vol: clamp(dmg / 25, 0.3, 1) }); else if (this.time > this.sizzle) { this.sizzle = this.time + 0.5; audio.play('hurt', { vol: 0.3 }); } this.shake(dmg / 90); } if (s.hp > 0 && Math.random() < 0.3) this.bark(s, from && from !== s ? 'ff' : 'hurt'); if (from && from !== s && from.bot) this.bark(from, 'sorry', true);
    if (s.hp <= 0) this.kill(s, cause, from);
  }
  private sizzle = 0;
  kill(s: Soldier, cause: string, from?: Soldier | null) {
    s.hp = 0; s.mode = 'dead'; s.mt = 0; if (!s.kvx && !s.kvz) { s.kvx = rr(-3, 3); s.kvz = rr(-3, 3); } s.vy = Math.max(s.vy, 5); if (s.y < 0.05) s.y = 0.05; if (s.carry) this.dropBattery(s);
    this.fx.splat(s.x, this.world.y(s.x, s.z) + 1, s.z, 0xb01818, 14); this.fx.decal(s.x, s.z, 2.2, 0x6a0c0c, 0.8); audio.play('death', { x: s.x, z: s.z });
    if (from && !from.bot && s.bot) this.stats.ff++; if (!s.bot) { this.stats.deaths++; this.steerPod = null; this.slow = 0.5; }
    const mine = !!from && !from.bot && s.bot, by = cause === 'strike' || cause === 'stiefel' || cause === 'lupe' ? this.running?.s.name : ''; const cz = mine ? `Todesursache: ${by ? `Ihr Antrag „${by}“.` : 'Sie.'}` : from && from !== s ? deathBy.kollege : deathBy[cause]; this.stats.dead.push(s.name); if (!s.bot || mine) this.hud.obit(s.name, pickOne(obits), cz);
    if (mine) { this.note(5, by ? `${s.name} steht im Weg. Ihr Antrag „${by}“ jetzt auch.` : `${s.name} wird von Ihnen versetzt. Endgültig.`); this.later(1.4, () => { if (this.phase === 'play') this.hud.toast('Formular 7b liegt bereit', 'Bitte Unfallhergang in drei Worten schildern', 'warn'); }); } else if (!s.bot) { const n = Math.round(this.time - s.since); if (from?.bot) this.note(6, by ? `${from.name} beantragt Hilfe. Sie trifft ${s.name}` : `${from.name} trifft. Leider ${s.name}`); else if (from === s && by) this.feats.add('self'), this.note(6, `${s.name} beantragt „${by}“ und bleibt stehen.`); else this.note(n < 14 ? 4 : 2, n < 14 ? `${s.name} hält ${Math.max(1, n)} ${n < 2 ? 'Sekunde' : 'Sekunden'} durch.` : `${s.name} fällt aus. ${cz ?? ''}`); } this.lastHurt = cz ?? '';
    if (!s.bot && s.weaps[0].def.id !== 'dienst') this.put('weapon', s.x, s.z, { w: s.weaps[0], delay: 1 });
    s.respawn = s.bot ? 14 : 2.6;
  }
  dropBattery(s: Soldier) { s.carry = false; s.tr.setBattery(null); const f = s.face; this.pickups.push({ kind: 'battery', x: s.x + Math.sin(f) * 0.9, z: s.z + Math.cos(f) * 0.9, y: 0.8, vy: 2, vx: 0, vz: 0, t: 9999, val: 1, delay: 0.7 }); audio.play('clank', { x: s.x, z: s.z }); }
  launch(s: Soldier, x: number, z: number, pow: number) { if (s.mode === 'dead' || s.mode === 'pod' || s.mode === 'gone') { if (s.mode !== 'dead') return; } const d = Math.hypot(s.x - x, s.z - z) || 1; s.kvx += (s.x - x) / d * pow; s.kvz += (s.z - z) / d * pow; s.vy = Math.max(s.vy, pow * 0.75); if (s.mode !== 'dead' && s.inv <= 0) { s.mode = 'tumble'; s.mt = 0; } }

  respawnSoldier(s: Soldier) {
    if (!s.bot) { if (this.lives <= 0) { if (!this.ended) { this.ended = true; this.phase = 'over'; this.phaseT = 0; audio.say('lost'); } s.respawn = 1e9; return; } this.lives--; audio.say('nachruecker'); }
    const ref = s.bot ? this.player : s; const a = rr(0, 7), d = s.bot ? 5 : 2.5; s.name = newName(); s.mode = 'pod'; this.equip(s); s.kvx = s.kvz = s.vy = 0; s.burn = 0; s.hookT = 0; const px = ref.x + Math.cos(a) * d, pz = ref.z + Math.sin(a) * d; s.x = px; s.z = pz; this.dropPod(px, pz, s, 50); if (!s.bot) this.hud.toast(`Nachrücker: ${s.name}`, this.lives > 0 ? `Noch ${this.lives} ${this.lives === 1 ? 'Planstelle' : 'Planstellen'} frei` : 'Letzte Planstelle. Bitte pfleglich behandeln.', 'info');
  }

  // ------------------------------------------------------------ enemies
  batch(k: string) { let b = this.eb.get(k); if (!b) { b = new Batch(withLod(enemyModels[k]), EDEF[k].boss ? 2 : 60, { crowd: !EDEF[k].boss }); this.eb.set(k, b); this.scene.add(b.mesh); } return b; }
  obatch(k: string, max = 40, geo?: () => THREE.BufferGeometry) { let b = this.ob.get(k); if (!b) { b = new Batch(geo ? geo() : objGeo(k), max, { cast: k !== 'bullet' && k !== 'staple' }); this.ob.set(k, b); this.scene.add(b.mesh); } return b; }
  rollEnemy(maxCost = 99): string { const l = factions[this.only ? this.only : this.guest && Math.random() < 0.4 ? this.guest : this.cfg.planet.faction].swarm.filter(e => e[2] <= this.cfg.diff && EDEF[e[0]].cost <= maxCost && this.enemies.reduce((n, q) => n + (q.def.id === e[0] && !q.dead ? 1 : 0), 0) < EDEF[e[0]].max); let t = l.reduce((a, c) => a + c[1], 0) * Math.random(); for (const c of l) { t -= c[1]; if (t <= 0) return c[0]; } return l[0]?.[0] ?? factions[this.cfg.planet.faction].swarm[0][0]; }
  spawnEnemy(id: string, x: number, z: number, awake = true, lift = 0): Enemy | null {
    const d = EDEF[id]; const live = this.enemies.reduce((n, e) => n + (e.dead ? 0 : 1), 0); if (live >= this.maxEnemies && !d.boss && id !== 'goldgnome') return null; const p = { x, z }; this.world.collide(p, d.r + 0.2);
    const hp = d.hp * (d.boss ? 1 + this.mul * 0.35 : 0.9 + this.mul * 0.12); const e: Enemy = { id: this.eid++, def: d, x: p.x, z: p.z, y: d.fly ?? 0, vx: 0, vz: 0, kx: 0, kz: 0, vy: 0, hp, maxHp: hp, face: rr(0, 6.28), walk: rr(0, 6), flash: 0, atk: 0, cd: rr(0.3, 1.5), st: 0, t: 0, tx: p.x, tz: p.z, dead: 0, spinX: 0, spinZ: 0, rx: 0, rz: 0, burn: 0, stun: 0, frozen: false, awake, tgt: null, born: 0, side: Math.random() < 0.5 ? -1 : 1, phase: rr(0, 6), hook: null, charging: false, boom: 0, scale: d.scale * rr(0.93, 1.08), lift, think: rr(0, 0.4), last: null, q: 0 };
    this.enemies.push(e); if (d.boss) this.bossE = e; return e;
  }
  spawnGroup(x: number, z: number, budget: number, awake: boolean, spread = 3) { let b = budget, n = 0; while (b > 0 && n < 14) { const id = this.rollEnemy(Math.max(1, b + 1)); b -= EDEF[id].cost; n++; if (!this.spawnEnemy(id, x + rr(-spread, spread), z + rr(-spread, spread), awake)) break; } return n; }
  offscreenPoint(dMin: number, dMax: number, near?: { x: number; z: number }) { const c = near ?? this.player; for (let i = 0; i < 24; i++) { const a = rr(0, 6.28), d = rr(dMin, dMax), x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d; if (Math.hypot(x, z) > RADIUS - 2) continue; if (Math.abs(x - this.cam.x) < 19 && z - this.cam.z < 9 && z - this.cam.z > -14 && i < 18) continue; const g = this.world; const k = (Math.floor(z + 64)) * 128 + Math.floor(x + 64); if (g.blocked[k] || g.flow[k] === 65535) continue; return { x, z }; } return null; }

  damageEnemy(e: Enemy, dmg: number, pen: number, dx: number, dz: number, knock: number, own: Soldier | null, blast = false): boolean {
    if (e.dead) return false; const d = e.def; e.awake = true; if (own) e.last = own; let weak = false;
    if (d.armor > pen && !blast && !((e.soft ?? 0) > this.time)) { const rear = dx * Math.sin(e.face) + dz * Math.cos(e.face); if (d.back && rear > 0.35) { dmg *= 1.6; weak = true; } else { dmg *= 0.28; if (Math.random() < 0.6) audio.play('pling', { x: e.x, z: e.z, vol: 0.5 }); this.fx.sparks(e.x - dx * d.r, this.world.y(e.x, e.z) + e.y + d.h * 0.6, e.z - dz * d.r, 3, 0xfff0b0, 5); } }
    if (e.frozen && !blast) { dmg *= 0.75; if (Math.random() < 0.3) audio.play('klirr', { x: e.x, z: e.z, vol: 0.4 }); }
    e.hp -= dmg; if (e.flash < 0.04) e.flash = d.boss ? 0.14 : d.cost >= 6 ? 0.2 : weak ? 1 : 0.6; if (weak && Math.random() < 0.5) this.fx.sparks(e.x - dx * d.r, this.world.y(e.x, e.z) + d.h * 0.6, e.z - dz * d.r, 3, 0xffd060, 5); const k = knock / d.mass; e.kx += dx * k; e.kz += dz * k; if (k > 2.4) e.stun = Math.max(e.stun, 0.25);
    if (e.hp <= 0) { this.killEnemy(e, dx, dz, blast ? 8 : 2 + knock * (knock >= 5 ? 1.2 : 0.6), own); return true; } return false;
  }
  killEnemy(e: Enemy, dx: number, dz: number, pow: number, own: Soldier | null) {
    if (e.dead) return; e.dead = 0.0001; const d = e.def, y = this.world.y(e.x, e.z) + e.y + d.h * 0.5, big = d.cost >= 6; if (e.hook) { e.hook.hookT = 0; e.hook = null; }
    e.kx += dx * pow / Math.sqrt(d.mass); e.kz += dz * pow / Math.sqrt(d.mass); e.vy = (3 + pow * 0.55) / Math.sqrt(d.mass) + 1; e.spinX = rr(-1, 1) * (4 + pow); e.spinZ = rr(-1, 1) * (4 + pow);
    const f = d.id === 'goldgnome' ? 'zwerge' : (Object.keys(factions) as Faction[]).find(k => factions[k].swarm.some(q => q[0] === d.id)) ?? this.cfg.planet.faction; this.fx.splat(e.x, y, e.z, d.goo, big ? 22 : 9, dx, dz); this.fx.decal(e.x + dx * 0.6, e.z + dz * 0.6, big ? 3.6 : rr(1.3, 2.1), f === 'krabbler' ? d.goo : f === 'geraete' ? 0x17181b : d.goo, 0.75); this.fx.chunk(e.x, y, e.z, big ? 12 : pow > 5 ? 5 : 3, f === 'geraete' ? pickOne([0xc3c9cf, 0x3a3d42, 0xd23a2a]) : f === 'zwerge' ? pickOne([d.goo, 0xf0b08e, 0xf6f3ea]) : d.goo, big ? 0.32 : 0.17, big ? 8 : 5); if (f === 'geraete') this.fx.sparks(e.x, y, e.z, big ? 20 : 6, 0x9ad8ff);
    audio.play(f === 'krabbler' ? 'splat' : f === 'geraete' ? 'crash' : 'smash', { x: e.x, z: e.z, vol: big ? 1 : 0.6, rate: big ? 0.7 : rr(0.9, 1.2) });
    if (d.id === 'alarmclock' && e.boom <= 0 && Math.random() < 0.5) { e.boom = 1; this.explode(e.x, e.z, 2.4, 90, own, { cause: 'alarmclock' }); }
    if (big && !d.boss) { this.explode(e.x, e.z, 2.0, 30, null, { soft: true, cause: d.id }); this.shake(0.3); }
    if (d.boss) { this.bossE = null; this.shake(1); this.slow = 1.2; for (let i = 0; i < 6; i++) this.later(0.2 + i * 0.22, () => { this.explode(e.x + rr(-2, 2), e.z + rr(-2, 2), 2.6, 60, null, { soft: true, cause: d.id }); }); }
    else if (own && !own.bot && big) this.slow = Math.max(this.slow, 0.07);
    if (own) { this.stats.kills++; own.lastKill = this.time; if (!own.bot) { this.streak++; this.streakT = 2.6; if ([8, 16, 30, 50].includes(this.streak)) { this.hud.toast([pickOne(['Vorgang beschleunigt', 'Zügig bearbeitet', 'Ohne Termin erledigt', 'Akkordzuschlag', 'Kurzer Dienstweg']), 'Sammelbescheid!', 'Massenentlassung!', 'Verwaltungsakt!'][[8, 16, 30, 50].indexOf(this.streak)], `${this.streak} auf einen Streich`, 'streak'); audio.play('streak'); if (this.streak >= 16) audio.say('streak'); } } if (this.streak % 6 === 5 || own.bot) this.bark(own, 'kill'); }
    if (d.id === 'goldgnome') { this.dropLoot(e.x, e.z, 7, 1.4); if (own) this.feats.add('gold'); this.note(4, 'Steuerflüchtling gestellt. Das Geld lebt.'); this.hud.toast('Steuerfahndung erfolgreich', 'Sichergestellt. Eine Quittung ist nicht vorgesehen.', 'win'); audio.play('streak'); }
    this.onKill?.(e); if (this.cfg.training) return; if (big ? !d.boss : Math.random() < 0.24) this.dropLoot(e.x, e.z, big ? 4 : 1); if (own && Math.hypot(e.x - this.player.x, e.z - this.player.z) < 15 && Math.random() < (this.giftT > 32 ? 0.5 : big ? 0.22 : 0.008)) this.dropStrat(e.x, e.z);
  }
  dropLoot(x: number, z: number, n: number, rare = 0) { if (this.cfg.twist === 'zahltag') n *= 2; for (let i = 0; i < n; i++) { const q = Math.random(), k = q < 0.012 * this.cfg.diff + rare * 0.06 ? 'loot2' : q < 0.24 + rare * 0.4 ? 'loot1' : 'loot0'; this.pickups.push({ kind: k, x, z, y: 0.6, vy: rr(4, 7), vx: rr(-3, 3), vz: rr(-3, 3), t: 120, val: 1, delay: 0.4 }); } }
  private timers: { t: number; f: () => void }[] = []; later(t: number, f: () => void) { this.timers.push({ t, f }); }

  explode(x: number, z: number, r: number, dmg: number, own: Soldier | null, o: { soft?: boolean; quiet?: boolean; cause?: string; immune?: Soldier | null; fire?: boolean; foe?: boolean; noTeam?: boolean; selfCap?: number } = {}) {
    if (!o.soft) r *= this.blastMul; const y = this.world.y(x, z); if (o.cause !== 'stiefel') this.fx.explosion(x, y + 0.2, z, r, { chunks: o.soft ? 4 : 8 }); if (!o.quiet) audio.play(r > 5 ? 'boomBig' : r > 2.6 ? 'boom' : 'boomSmall', { x, z }); const dp = Math.hypot(x - this.player.x, z - this.player.z); this.shake(clamp(r / 6, 0.1, 1.1) * clamp(1 - dp / 26, 0, 1));
    for (const e of this.enemies) { if (e.dead) continue; const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) - e.def.r; if (d > r || e.y > 5.5) continue; const k = 1 - clamp(d / r, 0, 1) * 0.65, l = Math.hypot(dx, dz) || 1; this.damageEnemy(e, dmg * k * (o.foe ? 0.4 : 1) * (own && own === this.player && !o.soft ? 1 + 0.3 * this.has('wumms') : 1), 9, dx / l, dz / l, 9 * k * Math.min(3, r / 3), own, true); }
    if (!o.noTeam) for (const s of this.soldiers) { if (s === o.immune || s.mode === 'pod' || s.mode === 'gone') continue; const d = Math.hypot(s.x - x, s.z - z); if (d > r + 0.3) continue; const k = 1 - clamp(d / r, 0, 1) * 0.75; const cap = s.bot ? 260 : ({ strike: 70, bricks: 32 } as Record<string, number>)[o.cause ?? ''] ?? 260; /* a tap picks the spot, so a bad one hurts but does not end you */ const dd = o.foe ? dmg * k : o.soft ? Math.min(26, dmg * 0.1) * k : Math.min(dmg * 0.55, cap) * k; const live = s.mode !== 'dead'; this.hurt(s, o.selfCap && s === own ? Math.min(o.selfCap, dd) : dd, o.cause ?? 'nade', own); if (dd > 8 || !live) this.launch(s, x, z, clamp(3 + r * 1.3 * k, 4, 12)); }
    for (const p of this.world.near(x, z, r + 3)) { const d = Math.hypot(p.x - x, p.z - z) - Math.max(0, ...p.col.map(c => c[2])); if (d < r) { if (p.hp === Infinity) { if (dmg < 400 || p.s < 0.01 || Math.hypot(p.x, p.z) > RADIUS) continue; this.breakProp(p); } else this.hitProp(p, dmg * (1 - 0.5 * clamp(d / r, 0, 1)), x, z); } }
    for (const n of this.nests) if (n.alive && dmg >= 100 && Math.hypot(n.x - x, n.z - z) < r + n.r * 0.8) { n.hp -= dmg >= 180 ? 2 : 1; if (n.hp <= 0) this.closeNest(n, own); else audio.play('thud', { x, z }); }
    this.mission.onExplosion(x, z, r, dmg);
  }
  hitProp(p: { hp: number } & any, dmg: number, x: number, z: number) { p.hp -= dmg; if (p.hp <= 0) this.breakProp(p, x, z); }
  breakProp(p: any, _x = 0, _z = 0) { if (!p.alive) return; const c = propCol(p.kind); this.world.killProp(p); const y = this.world.y(p.x, p.z); this.fx.chunk(p.x, y + p.h * 0.4, p.z, Math.round(clamp(p.h * 5, 4, 14)), c, clamp(p.h * 0.14, 0.12, 0.45), 5); this.fx.dust(p.x, p.z, 5, 2.5, p.h * 0.6); audio.play('break', { x: p.x, z: p.z, vol: 0.6 }); if (Math.random() < 0.12) this.dropLoot(p.x, p.z, 1); }
  closeNest(n: Nest, own: Soldier | null) { if (!n.alive) return; n.alive = false; this.stats.nests++; this.explode(n.x, n.z, 3.6, 70, own, { soft: true }); this.fx.chunk(n.x, this.world.y(n.x, n.z) + 1, n.z, 20, this.b.ground[2], 0.4, 9); n.obj.scale.y = 0.35; n.obj.position.y -= 0.25; this.fx.decal(n.x, n.z, 7, 0x0c0a08, 0.8); const F = factions[this.cfg.planet.faction]; if (!n.main) this.hud.toast(`${F.nest} geschlossen`, 'Wegen dauerhafter Betriebsferien', 'good'); audio.play('nestclose', { x: n.x, z: n.z }); if (!this.cfg.training) { this.dropLoot(n.x, n.z, 4, 0.4); this.dropStrat(n.x, n.z + 1.5); } this.mission.onNest(n); }
  shake(k: number) { this.cam.shake = Math.min(1.2, Math.max(this.cam.shake, k)); }

  // ------------------------------------------------------------ shooting
  findTarget(s: Soldier, range: number, dir: number | null, cone: number): Enemy | null {
    let best: Enemy | null = null, bs = 1e9; for (const e of this.enemies) { if (e.dead || e.y < -1) continue; const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz) - e.def.r; if (d > range + 1) continue; let sc = d; if (dir !== null) { const a = Math.abs(angDiff(Math.atan2(dx, dz), dir)) - Math.atan2(e.def.r * 0.7, Math.max(1, d)); if (a > cone) continue; sc = d * 0.45 + Math.max(0, a) * 24; } else if (e.def.id === 'alarmclock') sc *= 0.6; if (e === this.target) sc -= 1.2; if (!e.awake) sc += 5; if (d > 5 && sc < bs && this.world.blockedLine(s.x, s.z, e.x, e.z)) sc += 9; if (sc < bs) { bs = sc; best = e; } } return best;
  }
  fire(s: Soldier, dt: number, ang: number, tgt: Enemy | null) {
    const w = s.weaps[s.cur], d = w.def; if (s.reload > 0 || s.mode === 'tumble' || s.drink > 0 || s.carry) return; if (w.mag <= 0) { this.reload(s); return; }
    if (d.kind === 'beam') { this.beamFire(s, w, dt, ang); return; }
    if (s.cool > 0) return; s.cool += 60 / d.rpm / (s.bot ? 1 : 1 + 0.15 * this.has('takt')); if (s.cool < 0) s.cool = 0; w.mag--; const mine = s.bot ? 0 : 1; if (!s.bot && w.mag > 0 && w.mag <= d.mag * 0.2) audio.play('tick', { vol: 0.4 }); const y = 1.0; const mxx = s.x + Math.sin(ang) * 1.15 + Math.cos(ang) * 0.12, mzz = s.z + Math.cos(ang) * 1.15 - Math.sin(ang) * 0.12; if (!s.bot) { this.stats.shots++; this.shake(d.shake); const k = d.kind === 'rocket' ? 0.55 : d.pellets > 1 ? 0.4 : d.id === 'rotstift' ? 0.3 : d.id === 'mg' ? 0.09 : 0.05; this.cam.x -= Math.sin(ang) * k; this.cam.z -= Math.cos(ang) * k; } s.tr.recoil = 1;
    const spr = d.spread * (s.bot ? 2.2 - s.skill * 0.4 : 1) * (s.mode === 'dive' ? 0.6 : 1); let vr = 0; if (tgt) { const dist = Math.max(1, Math.hypot(tgt.x - s.x, tgt.z - s.z)); vr = ((tgt.y + tgt.def.h * tgt.scale * 0.55) - y) / dist * d.speed; }
    for (let i = 0; i < d.pellets; i++) { const a = ang + (Math.random() + Math.random() - 1) * spr, v = d.speed * (d.pellets > 1 ? rr(0.85, 1.1) : 1); this.bullets.push({ x: mxx, z: mzz, rel: y, vx: Math.sin(a) * v, vz: Math.cos(a) * v, vr, life: d.range / v, dmg: d.dmg * this.power(s, w), pen: d.pen, pierce: d.pierce + mine * this.has('durchschlag'), knock: d.knock, own: s, foe: false, col: d.col, kind: d.kind === 'rocket' ? 'rocket' : d.kind === 'flame' ? 'flame' : d.id === 'tacker' ? 'staple' : 'bullet', hit: [], blast: d.blast ?? 0, w: 1, t: 0, sx: s.x, sz: s.z }); }
    const my = this.world.y(s.x, s.z) + y + s.y; if (d.kind !== 'flame') this.fx.muzzle(mxx + Math.sin(ang) * 0.35, my, mzz + Math.cos(ang) * 0.35, ang, d.col, d.pellets > 1 || d.id === 'mg' ? 1.4 : 1); audio.play(d.sfx, { x: s.x, z: s.z, vol: s.bot ? 0.4 : 1, rate: rr(0.96, 1.05) });
    if (d.kind === 'bullet' && Math.random() < 0.7 && this.fx.density > 0.5) this.fx.p(s.x + Math.sin(ang) * 0.5, my, s.z + Math.cos(ang) * 0.5, { v: [Math.cos(ang) * 2.5 + rr(-0.5, 0.5), 3, -Math.sin(ang) * 2.5 + rr(-0.5, 0.5)], life: 0.6, s0: 0.14, s1: 0.14, c: 0xe8b84a, k: S.LEAF, g: 16, spin: 20 }); if (d.knock > 4 && !s.bot) { s.kvx -= Math.sin(ang) * 1.4; s.kvz -= Math.cos(ang) * 1.4; }
    if (w.mag <= 0) this.reload(s);
  }
  /** damage factor of weapon level and upgrades */
  private power(s: Soldier, w: Weap) { return s.bot ? 0.62 : (1 + 0.25 * (w.lvl - 1)) * (1 + 0.2 * this.has('schaden')); }
  private beamFire(s: Soldier, w: Weap, dt: number, ang: number) {
    const d = w.def; w.mag -= dt * 26; const x0 = s.x + Math.sin(ang), z0 = s.z + Math.cos(ang), y = this.world.y(s.x, s.z) + 1; let L = d.range; for (let t = 1; t < d.range; t += 0.5) { const p = this.world.hitProp(x0 + Math.sin(ang) * t, y, z0 + Math.cos(ang) * t); if (p && p.h > 1) { L = t; if (p.hp < Infinity) this.hitProp(p, 60 * dt, x0, z0); break; } }
    let near: Enemy | null = null, nt = L; for (const e of this.enemies) { if (e.dead) continue; const dx = e.x - x0, dz = e.z - z0, t = dx * Math.sin(ang) + dz * Math.cos(ang), o = Math.abs(dx * Math.cos(ang) - dz * Math.sin(ang)); if (t > -0.5 && t - e.def.r < nt && o < e.def.r + 0.35) { near = e; nt = Math.max(0.2, t - e.def.r * 0.6); } }
    if (near) { this.damageEnemy(near, d.dmg * 20 * dt * this.power(s, w) * (s.bot ? 1 : 1 + 0.15 * this.has('takt')), d.pen, Math.sin(ang), Math.cos(ang), 0.6 * dt * 20, s); near.burn = Math.max(near.burn, 0.6); if (!near.def.boss && near.def.cost < 6) near.stun = Math.max(near.stun, 0.05); const hy = this.world.y(near.x, near.z) + near.y + near.def.h * 0.5; if (Math.random() < 0.6) this.fx.sparks(x0 + Math.sin(ang) * nt, hy, z0 + Math.cos(ang) * nt, 2, 0x9af4ff, 5); L = nt; }
    const x1 = x0 + Math.sin(ang) * L, z1 = z0 + Math.cos(ang) * L, y1 = near ? this.world.y(near.x, near.z) + near.y + near.def.h * 0.5 : y; this.fx.beam(x0, y, z0, x1, y1, z1, 0.16 + Math.random() * 0.05, 0x5ad8ff, 1.2); this.fx.beam(x0, y, z0, x1, y1, z1, 0.06, 0xffffff, 3); this.fx.light(x1, y1 + 0.5, z1, 0x7ae8ff, 20, 0.08, 8); if (!s.bot) { this.stats.shots += dt * 10; if (near) this.stats.hits += dt * 10; audio.loop('beam'); this.beamOn = true; } if (w.mag <= 0) { w.mag = 0; this.reload(s); }
  }
  reload(s: Soldier) { const w = s.weaps[s.cur]; if (s.reload > 0 || w.mag >= this.magOf(s)) return; s.reloadMax = s.reload = w.def.reload * (s.bot ? 1.3 : 1 - 0.15 * this.has('magazin')); if (!s.bot) audio.play('reload'); if (Math.random() < 0.25) this.bark(s, 'reload'); }

  private updateBullets(dt: number) {
    const bl = this.obatch('bullet', 160), st = this.obatch('staple', 60), rk = this.obatch('rocketp', 12, () => objGeo('rocket')); bl.begin(); st.begin(); rk.begin();
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]; b.t += dt; let gone = (b.life -= dt) <= 0; const ox = b.sx ?? b.x, oz = b.sz ?? b.z; b.x += b.vx * dt; b.z += b.vz * dt; b.sx = b.sz = undefined; const dx = b.x - ox, dz = b.z - oz, len = Math.hypot(dx, dz) || 1e-4, nx = dx / len, nz = dz / len; b.rel += b.vr * dt; const g = this.world.y(b.x, b.z);
      if (b.kind === 'flame') { const v = Math.exp(-1.5 * dt); b.vx *= v; b.vz *= v; if (Math.random() < 0.9) this.fx.p(b.x, g + b.rel, b.z, { v: [b.vx * 0.3, 1, b.vz * 0.3], life: 0.28, s0: 0.5 + b.t * 1.8, s1: 0.9 + b.t * 3, c: 0xffd070, c1: 0xff3000, glow: 2.4, add: true, k: S.FLAME }); }
      if (b.kind === 'rocket') { this.fx.p(ox, g + b.rel, oz, { life: 0.7, s0: 0.4, s1: 1.3, c: 0xe8e0d8, a: 0.5, k: S.SMOKE }); this.fx.sparks(ox, g + b.rel, oz, 1, 0xffd060, 4); }
      const hits: [number, Enemy | Soldier][] = [];
      if (!b.foe) for (const e of this.enemies) { if (e.dead || b.hit.includes(e.id)) continue; const R = e.def.r * e.scale + (b.kind === 'flame' ? 0.5 : 0.22), t = clamp((e.x - ox) * nx + (e.z - oz) * nz, 0, len), px = ox + nx * t - e.x, pz = oz + nz * t - e.z; if (px * px + pz * pz < R * R && b.rel > e.y - 0.9 && b.rel < e.y + e.def.h * e.scale + 0.8) hits.push([t, e]); }
      if (b.foe || b.own) for (const s of this.soldiers) { if (s === b.own || s.mode === 'dead' || s.mode === 'pod' || s.mode === 'gone' || s.inv > 0 || (s.mode === 'dive' && b.foe && s.mt < 0.4)) continue; if (!b.foe && (b.t < 0.12 || b.kind === 'flame' || b.hit.includes(-s.id - 1))) continue; const t = clamp((s.x - ox) * nx + (s.z - oz) * nz, 0, len), px = ox + nx * t - s.x, pz = oz + nz * t - s.z; if (px * px + pz * pz < 0.2) hits.push([t, s]); }
      for (const tu of this.turrets) if (tu.kind === 'glocke' && b.foe && Math.hypot(b.x - tu.x, b.z - tu.z) < 4.6 && Math.hypot(ox - tu.x, oz - tu.z) >= 4.6) { gone = true; tu.hp -= b.dmg; this.fx.p(b.x, g + 1, b.z, { life: 0.3, s0: 0.5, s1: 2.2, c: 0xaef2ff, glow: 2, add: true, k: S.RING }); audio.play('pling', { x: b.x, z: b.z, vol: 0.4 }); }
      hits.sort((a, c) => a[0] - c[0]);
      for (const [t, q] of hits) { const hx = ox + nx * t, hz = oz + nz * t; if ('def' in q) { b.hit.push(q.id); if (b.own && !b.own.bot && b.kind !== 'rocket' && b.src !== 'turret' && b.hit.length === 1) this.stats.hits += 1 / (b.own.weaps[0]?.def.pellets ?? 1); if (b.kind === 'rocket') { this.stats.hits++; gone = true; b.x = hx; b.z = hz; break; } if (b.kind === 'flame') { q.burn = Math.max(q.burn, 2.5); } else this.fx.splat(hx, this.world.y(hx, hz) + b.rel, hz, q.def.goo, 3, nx, nz); if (b.own && !b.own.bot && b.src !== 'turret' && Math.random() < 0.14 * this.has('brand')) q.burn = Math.max(q.burn, 2.2); this.damageEnemy(q, b.dmg, b.pen, nx, nz, b.knock, b.own); if (b.pierce-- <= 0) { gone = true; break; } } else { if (b.foe) { this.hurt(q, b.dmg, b.src ?? (b.w > 1 ? 'lantern' : 'stapler')); q.kvx += nx * 2; q.kvz += nz * 2; } else { b.hit.push(-q.id - 1); this.hurt(q, b.dmg * (q.bot ? 0.35 : 0.12), 'kollege', b.own); } if (b.kind === 'rocket' || b.foe) { gone = true; b.x = hx; b.z = hz; break; } } }
      if (!gone) { const n = Math.ceil(len / 0.6); for (let k = 1; k <= n; k++) { const px = ox + dx * k / n, pz = oz + dz * k / n, p = this.world.hitProp(px, this.world.y(px, pz) + b.rel, pz); if (p) { gone = true; b.x = px; b.z = pz; if (b.kind !== 'flame' && b.kind !== 'rocket') { this.fx.chunk(px, g + b.rel, pz, 1, propCol(p.kind), 0.1, 3); if (Math.random() < 0.3) this.fx.dust(px, pz, 1, 1, 0.5); } if (p.hp < Infinity) this.hitProp(p, b.dmg, ox, oz); break; } } if (Math.hypot(b.x, b.z) > RADIUS + 6 || b.rel < -0.3) gone = true; }
      if (gone) { if (b.blast) this.explode(b.x, b.z, b.blast, b.dmg, b.own, { cause: 'rakete', selfCap: 45 }); if (b.kind === 'orb') this.fx.p(b.x, g + 1, b.z, { life: 0.25, s0: 0.6, s1: 1.6, c: b.col, glow: 3, add: true }); this.bullets[i] = this.bullets[this.bullets.length - 1]; this.bullets.pop(); continue; }
      if (b.kind === 'flame') continue; const y = g + b.rel; if (b.kind === 'orb') { this.fx.p(b.x, y, b.z, { life: 0.07, s0: 0.9, s1: 0.7, c: b.col, glow: 3, add: true }); this.fx.p(b.x, y, b.z, { life: 0.25, s0: 0.45, s1: 0.05, c: b.col, glow: 2, add: true }); continue; } _q.setFromEuler(_e.set(b.kind === 'rocket' ? Math.PI / 2 : 0, Math.atan2(b.vx, b.vz), 0, 'YXZ')); _m.compose(_v.set(b.x, y, b.z), _q, b.kind === 'rocket' ? _s.set(0.22, 0.28, 0.22) : _s.set(1, 1, b.foe ? 0.6 : 1)); (b.kind === 'staple' ? st : b.kind === 'rocket' ? rk : bl).add(_m, 0, 0, 0, 0);
    }
    if (!(bl.mesh as any)._b) { (bl.mesh as any)._b = 1; (bl.mesh as any).material = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.1, 0.9) }); } bl.end(); st.end(); rk.end();
  }

  // ------------------------------------------------------------ throwables
  throwAt(kind: Thrown['kind'], x: number, y: number, z: number, tx: number, tz: number, own: Soldier | null, o: Partial<Thrown> = {}) { const d = Math.hypot(tx - x, tz - z), T = o.T ?? 0.4 + d * 0.035, g = 24, ty = this.world.y(tx, tz); this.thrown.push({ kind, x, y, z, vx: (tx - x) / T, vz: (tz - z) / T, vy: (ty - y + 0.5 * g * T * T) / T, t: 0, own, tx, tz, r: 3, dmg: 230, rot: 0, ang: Math.atan2(tx - x, tz - z), T, ...o }); }
  /** a grenade, or the request in slot 0 to 2 */
  playerThrow(tx: number, tz: number, what: 'nade' | number) {
    const s = this.player, slot = what === 'nade' ? null : this.slots[what]; if (this.phase !== 'play' || this.choice || (what !== 'nade' && (!slot || this.lockT[what] > 0))) return false; if (s.mode === 'ok' && s.carry) { this.hud.toast('Hände voll', 'Erst die Batterie abliefern. Oder hechten, dann fällt sie.', 'warn'); audio.play('codebad'); return false; } if (s.mode !== 'ok') return false;
    const d = Math.hypot(tx - s.x, tz - s.z), M = what === 'nade' ? 14 : 19; if (d > M) { tx = s.x + (tx - s.x) * M / d; tz = s.z + (tz - s.z) * M / d; } if (what === 'nade' && s.nades <= 0) { audio.play('codebad'); this.hud.toast('Keine Granaten', 'Nachschub kommt gleich von selbst', 'warn'); return false; } s.face = s.aim = Math.atan2(tx - s.x, tz - s.z); s.throwT = 0.35; s.reload = 0;
    if (what === 'nade') { s.nades--; this.throwAt('nade', s.x, this.world.y(s.x, s.z) + 1.6, s.z, tx, tz, s); audio.play('throw'); if (Math.random() < 0.4) this.bark(s, 'nade'); return true; }
    const st = slot!.s; this.stats.strats++; if (this.time < this.freeT) this.lockT[what] = st.w < 2 ? 9 : 4; else if (Math.random() < 0.34 * this.has('kopierer')) this.hud.toast('Kopie einbehalten', `${st.name} bleibt in der Mappe`, 'good'); else if (--slot!.n <= 0) this.slots[what] = null;
    if (this.cfg.first && st.id === 'stiefel') this.mission.hint = ''; this.throwAt('beacon', s.x, this.world.y(s.x, s.z) + 1.6, s.z, tx, tz, s, { strat: st }); audio.play('throw'); audio.play('codeok', { vol: 0.6 }); this.bark(s, 'strike'); return true;
  }
  private updateThrown(dt: number) {
    const keys = ['grenade', 'beacon', 'acid', 'toast']; const bs = keys.map(k => this.obatch(k, 24)); bs.forEach(b => b.begin()); const ball = this.obatch('ball', 10, dungBall); ball.begin();
    for (let i = this.thrown.length - 1; i >= 0; i--) {
      const t = this.thrown[i]; t.t += dt; t.rot += dt * 9;
      if (t.kind === 'ball') { t.x += t.vx * dt; t.z += t.vz * dt; const g = this.world.y(t.x, t.z), R = 1.05; t.y = g + R; if (Math.random() < 0.3) this.fx.dust(t.x, t.z, 1, 1, 0.8); let end = t.t > 3.2; const pp = { x: t.x, z: t.z }; for (const p of this.world.near(t.x, t.z, 4)) for (const c of p.col) if (Math.hypot(c[0] - t.x, c[1] - t.z) < c[2] + R * 0.8) { if (p.hp < 200) this.breakProp(p); else end = true; } void pp; if (Math.hypot(t.x, t.z) > RADIUS) end = true; for (const s of this.soldiers) if (s.mode === 'ok' && Math.hypot(s.x - t.x, s.z - t.z) < R + 0.4) { this.hurt(s, t.dmg, 'dungbeetle'); this.launch(s, t.x - t.vx * 0.2, t.z - t.vz * 0.2, 8); } for (const e of this.enemies) if (!e.dead && e.def.mass < 3 && e.y < 1 && Math.hypot(e.x - t.x, e.z - t.z) < R + e.def.r) this.damageEnemy(e, 200, 9, t.vx / 9, t.vz / 9, 8, null, true); if (end) { this.fx.chunk(t.x, g + 1, t.z, 14, 0x6b4a2a, 0.3, 6); this.fx.dust(t.x, t.z, 8, 3, 1.4); audio.play('splat', { x: t.x, z: t.z, rate: 0.6 }); this.thrown.splice(i, 1); continue; } _q.setFromAxisAngle(_v.set(t.vz, 0, -t.vx).normalize(), t.rot); _m.compose(_v.set(t.x, t.y, t.z), _q, _s.set(1, 1, 1)); ball.add(_m); continue; }
      const stuck = t.kind === 'nade' && t.vx === 0 && t.vy === 0; if (!stuck) { t.vy -= 24 * dt; t.x += t.vx * dt; t.y += t.vy * dt; t.z += t.vz * dt; } const g = this.world.y(t.x, t.z);
      if (t.kind === 'nade') { if (t.y <= g + 0.17) { t.y = g + 0.17; if (Math.abs(t.vy) > 4) { t.vy *= -0.3; t.vx *= 0.35; t.vz *= 0.35; audio.play('clank', { x: t.x, z: t.z, vol: 0.4 }); } else { t.vx = t.vz = t.vy = 0; } } this.fx.p(t.x, t.y + 0.25, t.z, { v: [rr(-1, 1), 2, rr(-1, 1)], life: 0.25, s0: 0.25, s1: 0.05, c: 0xffd060, glow: 4, add: true }); this.fx.mark(t.x, t.z, t.r * this.blastMul, t.own && !t.own.bot ? 0xffb040 : 0xff5030, clamp(t.t / (t.T + 0.5), 0, 1), 0.7); const touch = t.t > 0.2 && this.enemies.some(e => !e.dead && Math.hypot(e.x - t.x, e.z - t.z) < e.def.r + 0.25 && t.y - g < e.y + e.def.h + 0.3); if (t.t > t.T + 0.5 || touch) { this.explode(t.x, t.z, t.r, t.dmg, t.own, { cause: 'nade' }); this.thrown.splice(i, 1); continue; } }
      else if (t.y <= g + 0.15) { t.y = g; if (t.kind === 'beacon' && t.strat) { this.strikes.push({ s: t.strat, x: t.x, z: t.z, ang: t.ang, t: 0, T: t.strat.delay, n: 0, own: t.own, x2: 0, z2: 0, by: t.own?.name, blind: this.soldiers.filter(s => s.bot && s !== t.own && Math.random() < 0.3).map(s => s.id) }); audio.play('beacon', { x: t.x, z: t.z }); audio.say('antrag'); } else if (t.kind === 'acid') { for (let k = 0; k < 10; k++) this.fx.p(t.x, g + 0.3, t.z, { v: [rr(-3, 3), rr(1, 4), rr(-3, 3)], life: 0.5, s0: 0.5, s1: 0.1, c: 0xd7f24a, g: 12, k: S.SPLAT }); this.fx.decal(t.x, t.z, t.r * 1.7, 0x9ac020, 0.6); audio.play('acid', { x: t.x, z: t.z }); for (const s of this.soldiers) if (Math.hypot(s.x - t.x, s.z - t.z) < t.r) { this.hurt(s, t.dmg, 'stinkbug'); s.slow = Math.max(s.slow, 1.6); } } else if (t.kind === 'toast' || t.kind === 'mortar') this.explode(t.x, t.z, t.r, t.dmg, t.own, t.kind === 'toast' ? { foe: true, cause: 'toaster' } : { cause: 'strike' }); this.thrown.splice(i, 1); continue; }
      if (t.kind === 'acid' || t.kind === 'toast' || t.kind === 'mortar') this.fx.mark(t.tx, t.tz, t.kind === 'acid' ? t.r : t.r * this.blastMul, t.kind === 'mortar' ? 0xffb040 : t.kind === 'acid' ? 0xc8ff30 : 0xff4020, clamp(t.t / t.T, 0, 1)); if (t.kind === 'toast' || t.kind === 'mortar') this.fx.p(t.x, t.y, t.z, { life: 0.5, s0: 0.3, s1: 0.9, c: 0x777068, a: 0.4, k: S.SMOKE });
      _q.setFromEuler(_e.set(t.rot, t.rot * 0.6, 0)); _m.compose(_v.set(t.x, t.y, t.z), _q, _s.set(1, 1, 1)); bs[t.kind === 'nade' || t.kind === 'mortar' ? 0 : t.kind === 'beacon' ? 1 : t.kind === 'acid' ? 2 : 3].add(_m);
    } bs.forEach(b => b.end()); ball.end();
  }

  useStim() { const s = this.player; if (s.mode !== 'ok' || s.drink > 0 || s.stims <= 0 || s.hp >= s.maxHp) { if (s.stims <= 0) audio.play('codebad'); return; } s.stims--; s.drink = 0.55; s.reload = 0; audio.play('drink'); this.bark(s, 'drink'); }
  dive(s = this.player, a?: number) { if (s.mode !== 'ok' || s.diveCd > 0 || s.hookT > 0) return; if (s.carry) this.dropBattery(s); const m = Math.hypot(s.mx, s.mz), d = a ?? (m > 0.2 ? Math.atan2(s.mx, s.mz) : s.face); s.mode = 'dive'; s.mt = 0; s.face = d; s.kvx = Math.sin(d) * 11.5; s.kvz = Math.cos(d) * 11.5; s.vy = 4.2; s.y = Math.max(s.y, 0.05); s.diveCd = 0.95 - (s.bot ? 0 : 0.14 * this.has('turnschuhe')); s.drink = 0; s.burn = 0; if (!s.bot && this.time > this.perfT && this.closeCall(s)) { this.perfT = this.time + 5; this.slow = 0.55; const w = s.weaps[s.cur], mx = this.magOf(s), full = w.mag >= mx; if (!full) { s.reload = 0; w.mag = mx; } this.fx.p(s.x, this.world.y(s.x, s.z) + 0.3, s.z, { life: 0.45, s0: 1, s1: 7, c: 0xffe9b0, glow: 1.6, add: true, k: S.RING }); s.inv = Math.max(s.inv, 0.5); this.hud.toast('Fristgerecht ausgewichen', full ? 'Das war knapp. Ihr Nachrücker ist enttäuscht.' : 'Magazin wurde unbürokratisch aufgefüllt', 'good'); audio.play('reloaded'); } audio.play('dive', { x: s.x, z: s.z, vol: s.bot ? 0.4 : 1 }); this.fx.dust(s.x, s.z, 4, 2); }

  /** something was about to hit: the dive in the last moment is rewarded */
  private closeCall(s: Soldier) {
    for (const e of this.enemies) {
      if (e.dead || !e.awake) continue; const x = s.x - e.x, z = s.z - e.z, D = Math.hypot(x, z) - e.def.r, b = e.def.brain, at = (r: number) => Math.hypot(s.x - e.tx, s.z - e.tz) < r;
      const ahead = (dx: number, dz: number, len: number) => { const f = x * dx + z * dz; return f > 0 && f < len && Math.abs(x * dz - z * dx) < e.def.r + 1.6; };
      if (b === 'charge' && (e.st === 2 ? ahead(e.tx, e.tz, 10) : e.st === 1 && e.atk > 0.6 && ahead(Math.sin(e.face), Math.cos(e.face), 14))) return true;
      if (b === 'vacuum' && (e.st === 3 ? ahead(e.tx, e.tz, 12) : e.st === 2 && e.t > 0.6 && ahead(Math.sin(e.face), Math.cos(e.face), 20))) return true;
      if (b === 'boom' && e.boom > 1.35 && D < 3.6) return true; if (b === 'leap' && e.tgt === s && (e.st === 2 || e.st === 1 && e.atk > 0.6) && D < 9) return true; if (b === 'fly' && e.st === 1 && D < 4) return true;
      if (b === 'king' && (e.st === 1 || e.st === 2) && e.t > 0.3 && at(5)) return true; if (b === 'mole' && (e.st === 1 || e.st === 4) && e.t > 0.3 && at(4.6)) return true; if ((b === 'stalk' || b === 'shield') && e.st === 1 && e.atk > 0.5 && D < e.def.range + 0.8) return true;
    }
    if (this.thrown.some(t => t.kind === 'ball' ? Math.hypot(t.x - s.x, t.z - s.z) < 4.5 && (s.x - t.x) * t.vx + (s.z - t.z) * t.vz > 0 : (t.kind === 'acid' || t.kind === 'toast') && t.T - t.t < 0.4 && Math.hypot(t.tx - s.x, t.tz - s.z) < t.r)) return true;
    return this.bullets.some(b => { if (!b.foe) return false; const x = s.x - b.x, z = s.z - b.z, v = Math.hypot(b.vx, b.vz); return Math.hypot(x, z) < 3 && x * b.vx + z * b.vz > 0 && Math.abs(x * b.vz - z * b.vx) / v < 0.8; });
  }

  // ------------------------------------------------------------ per-frame
  private updateSoldier(s: Soldier, dt: number) {
    const W = this.world; if (s.mode === 'pod' || s.mode === 'gone') return; s.mt += dt; s.barkT -= dt; s.inv -= dt; s.cool = Math.max(s.cool - dt, s.firing ? -dt : 0); s.diveCd -= dt; s.hurtT = Math.max(0, s.hurtT - dt); s.slow -= dt; s.throwT -= dt; const st = s.tr.state.value; st.y = Math.max(0, st.y - dt * 5);
    if (s.mode === 'dead') { s.respawn -= dt; if (s.respawn <= 0 && this.phase === 'play') { this.respawnSoldier(s); return; } }
    if (s.mode === 'ok') {
      if (!s.bot && s.reload <= 0 && s.drink <= 0 && !s.carry && s.weaps[s.cur].mag <= 0) this.reload(s);
      if (s.reload > 0 && (s.reload -= dt) <= 0) { const w = s.weaps[s.cur]; w.mag = this.magOf(s); if (!s.bot) audio.play('reloaded'); }
      if (s.drink > 0 && (s.drink -= dt) <= 0) { s.hp = s.maxHp; for (let i = 0; i < 10; i++) this.fx.p(s.x + rr(-0.5, 0.5), W.y(s.x, s.z) + rr(0.2, 1.8), s.z + rr(-0.5, 0.5), { v: [0, 2, 0], life: 0.6, s0: 0.3, s1: 0.05, c: 0x9af07a, glow: 2, add: true }); }
      const sp = 6.1 * (s.bot ? 1 : 1 + 0.1 * this.has('turnschuhe')) * (s.carry ? 0.68 : 1) * (s.slow > 0 ? 0.5 : 1) * (s.drink > 0 ? 0.6 : 1) * (s.firing ? 0.84 : 1.04), hz = W.hazard(s.x, s.z), slip = this.b.hazardKind === 'slip' && hz > 0.45, acc = slip ? 2.2 : 14; if (hz > 0.45 && this.b.hazardKind === 'mud') s.slow = Math.max(s.slow, 0.15); s.vx += (s.mx * sp - s.vx) * Math.min(1, acc * dt); s.vz += (s.mz * sp - s.vz) * Math.min(1, acc * dt);
      if (s.hookT > 0) { s.hookT -= dt; }
      const mv = Math.hypot(s.vx, s.vz); if (s.firing || s.throwT > 0) s.face = turnTo(s.face, s.aim, 16 * dt); else if (mv > 0.6) { s.face = turnTo(s.face, Math.atan2(s.vx, s.vz), 13 * dt); s.aim = s.face; } s.step += mv * dt; if (s.step > 1.9) { s.step = 0; audio.play('step', { x: s.x, z: s.z, vol: s.bot ? 0.2 : 0.5 }); if (this.fx.density > 0.5 && this.b.style !== 4) this.fx.dust(s.x, s.z, 1, 0.6, 0.45); }
    } else { s.vx = s.vz = 0; s.firing = false; }
    if (s.y > 0 || s.vy > 0) { s.vy -= 21 * this.grav * dt; s.y += s.vy * dt; if (s.y <= 0) { s.y = 0; const hard = s.vy < -5; s.vy = 0; if (s.mode !== 'ok') { this.fx.dust(s.x, s.z, 5, 2); audio.play('thud', { x: s.x, z: s.z, vol: 0.5 }); if (hard && s.mode !== 'dive') { s.vy = 2.2; s.y = 0.01; } } } }
    const fr = Math.exp(-(s.y > 0.1 ? 1.4 : s.mode === 'ok' ? 7 : 5) * dt); s.kvx *= fr; s.kvz *= fr; s.x += (s.vx + s.kvx) * dt; s.z += (s.vz + s.kvz) * dt;
    if (s.mode === 'dive' && s.mt > 0.72) { s.mode = 'ok'; s.mt = 0; } if (s.mode === 'tumble' && s.mt > 0.75 && (s.y <= 0 || s.mt > 1.1) && Math.hypot(s.kvx, s.kvz) < 3) { s.mode = 'ok'; s.mt = 0; s.inv = Math.max(s.inv, 0.35); }
    const ox = s.x, oz = s.z; W.collide(s, 0.42); if (s.bot && Math.hypot(ox - s.x, oz - s.z) > 0.01) s.stuck += dt; else s.stuck = Math.max(0, s.stuck - dt * 0.5);
    for (const e of this.enemies) if (!e.dead && e.y < 1.2 && e.y > -1 && e.def.mass <= 2 && !e.def.fly && s.mode === 'ok') { const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz) || 0.01, m = e.def.r + 0.3; if (d < m) { e.x += dx / d * (m - d); e.z += dz / d * (m - d); } } else if (!e.dead && e.y < 1.2 && e.y > -1 && e.def.mass > 2) { const dx = s.x - e.x, dz = s.z - e.z, d = Math.hypot(dx, dz), m = e.def.r + 0.4; if (d < m && d > 0.01) { s.x += dx / d * (m - d); s.z += dz / d * (m - d); } }
    if (s.mode !== 'dead') { const hz = W.hazard(s.x, s.z); if (hz > 0.5 && s.y < 0.1) { if (this.b.hazardKind === 'burn') s.burn = Math.max(s.burn, 0.8); else if (this.b.hazardKind === 'shock') { if (Math.random() < dt * 6) { this.fx.sparks(s.x, W.y(s.x, s.z) + 0.5, s.z, 5, 0x7ae0ff); audio.play('zap', { x: s.x, z: s.z, vol: 0.3 }); } this.hurt(s, 11 * dt, 'hazard'); s.slow = Math.max(s.slow, 0.2); } } if (s.burn > 0) { s.burn -= dt; this.hurt(s, 13 * dt, 'hazard'); if (Math.random() < 0.5) this.fx.fire(s.x, W.y(s.x, s.z) + 0.8, s.z, 0.7); } }
    const y = W.y(s.x, s.z) + s.y; s.tr.pose(dt, s.x, y, s.z, s.face, Math.atan2(s.vx, s.vz), Math.hypot(s.vx, s.vz), s.mode === 'dive' ? 1 : s.mode === 'tumble' ? 2 : s.mode === 'dead' ? (s.y > 0 ? 2 : 1) : s.drink > 0 ? 3 : s.throwT > 0 ? 4 : 0, s.mode === 'dead' && s.y <= 0 ? 0.4 : s.mode === 'ok' ? 0.35 - s.throwT : s.mt);
    if (s.inv > 0 && s.mode === 'ok') st.y = Math.max(st.y, 0.06 + 0.06 * Math.sin(this.time * 25));
  }

  private playerControl(dt: number) {
    const s = this.player, I = this.intent; s.mx = I.mx; s.mz = I.mz; s.firing = false; this.target = null; if (s.mode !== 'ok' || this.phase !== 'play') return; if (s.carry) { return; }
    const w = s.weaps[s.cur].def, rg = w.range; if (!I.fire) { const m = s.weaps[s.cur], mx = this.magOf(s); if (w.kind === 'beam' && s.reload <= 0) m.mag = Math.min(mx, m.mag + dt * 22); else if ((this.idleT += dt) > 1.2 && m.mag < mx * 0.6) this.reload(s); return; } this.idleT = 0; let ang: number, t: Enemy | null;
    if (I.aiming) { const raw = Math.atan2(I.ax, I.az); t = this.findTarget(s, rg, raw, 0.3); ang = raw; } else { t = this.findTarget(s, rg, null, 9); if (t && w.kind === 'rocket' && Math.hypot(t.x - s.x, t.z - s.z) < 5) t = this.enemies.filter(e => !e.dead && Math.hypot(e.x - s.x, e.z - s.z) >= 5 && Math.hypot(e.x - s.x, e.z - s.z) < rg).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0] ?? t; ang = t ? 0 : s.face; }
    if (t) { const tt = Math.hypot(t.x - s.x, t.z - s.z) / w.speed; ang = Math.atan2(t.x + (t.vx + t.kx) * tt * 0.8 - s.x, t.z + (t.vz + t.kz) * tt * 0.8 - s.z); } this.target = t; s.firing = true; s.aim = turnTo(s.aim, ang, (I.aiming ? 22 : 15) * dt); if (Math.abs(angDiff(s.aim, ang)) < 0.35) this.fire(s, dt, s.aim, t);
  }

  private botControl(s: Soldier, dt: number) {
    if (s.mode !== 'ok') return; const p = this.player, W = this.world; s.think -= dt;
    if (s.think <= 0) { s.think = rr(0.25, 0.45); const g = this.findTarget(s, s.weaps[0].def.range, null, 9); s.tgt = g; const a = s.id * 2.6 + Math.sin(this.time * 0.13 + s.id) * 0.9 + p.face; const L = p.mode === 'pod' || p.mode === 'dead' ? 0 : 1; s.ox = p.x + Math.cos(a) * 3.6 * L; s.oz = p.z + Math.sin(a) * 3.6 * L; if (Math.hypot(s.x - p.x, s.z - p.z) > 34 && p.mode === 'ok') { s.x = p.x + Math.cos(a) * 14; s.z = p.z + Math.sin(a) * 14; W.collide(s, 0.5); } if (s.hp < 45 && s.stims > 0 && s.drink <= 0) { s.stims--; s.drink = 0.55; } if (g && s.nades > 0 && Math.random() < 0.035) { const n = this.enemies.filter(e => !e.dead && Math.hypot(e.x - g.x, e.z - g.z) < 3).length, d = Math.hypot(g.x - s.x, g.z - s.z); if (n > 3 && d > 5 && this.alive.every(q => Math.hypot(q.x - g.x, q.z - g.z) > 3.8)) { s.nades--; s.throwT = 0.35; s.aim = Math.atan2(g.x - s.x, g.z - s.z); this.throwAt('nade', s.x, W.y(s.x, s.z) + 1.6, s.z, g.x, g.z, s); this.bark(s, 'nade', true); } } if (!g && Math.random() < 0.012) this.bark(s, 'idle'); if (this.time - s.lastKill > 40 && s.nades < 2) s.nades++; }
    let dx = s.ox - s.x, dz = s.oz - s.z; const d = Math.hypot(dx, dz); let mx = 0, mz = 0; if (d > 1.6) { mx = dx / d; mz = dz / d; if (s.stuck > 0.4 || d > 9) { const o = { x: 0, z: 0 }; if (W.flowDir(s.x, s.z, o)) { mx = o.x; mz = o.z; } } }
    for (const t of this.strikes) { if (t.blind?.includes(s.id)) continue; const R = strikeR(t.s.id); const ex = s.x - t.x, ez = s.z - t.z, l = Math.hypot(ex, ez); if (R && l < R + 1.8) { mx = ex / (l || 1); mz = ez / (l || 1); if (t.T - t.t < 0.8 && Math.random() < dt * 5) this.dive(s, Math.atan2(mx, mz)); } } for (const t of this.thrown) if (t.kind === 'nade' && t.t > t.T * 0.6) { const ex = s.x - t.x, ez = s.z - t.z, l = Math.hypot(ex, ez); if (l < 4) { mx = ex / (l || 1); mz = ez / (l || 1); if (Math.random() < dt * 3) this.dive(s, Math.atan2(mx, mz)); } }
    const g = s.tgt; if (g && !g.dead) { const gd = Math.hypot(g.x - s.x, g.z - s.z); if (gd < 4 && g.def.brain !== 'stare') { mx = mx * 0.4 - (g.x - s.x) / gd; mz = mz * 0.4 - (g.z - s.z) / gd; } } for (const q of this.soldiers) if (q !== s && q.mode === 'ok') { const ex = s.x - q.x, ez = s.z - q.z, l = Math.hypot(ex, ez); if (l < 1.5 && l > 0.01) { mx += ex / l * 0.7; mz += ez / l * 0.7; } }
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; } s.mx += (mx - s.mx) * Math.min(1, 8 * dt); s.mz += (mz - s.mz) * Math.min(1, 8 * dt); s.firing = false; if (g && !g.dead && s.reload <= 0 && s.drink <= 0) { const w = s.weaps[0].def, tt = Math.hypot(g.x - s.x, g.z - s.z) / w.speed, a = Math.atan2(g.x + g.vx * tt - s.x, g.z + g.vz * tt - s.z); s.firing = true; s.aim = turnTo(s.aim, a, 9 * dt); const px = p.x - s.x, pz = p.z - s.z, al = px * Math.sin(s.aim) + pz * Math.cos(s.aim), off = Math.abs(px * Math.cos(s.aim) - pz * Math.sin(s.aim)); const risky = al > 0 && al < Math.hypot(g.x - s.x, g.z - s.z) && off < 0.7; if (Math.abs(angDiff(s.aim, a)) < 0.2 && (!risky || Math.random() < 0.02) && Math.sin(this.time * 2.1 + s.id * 2) > -0.55) this.fire(s, dt, s.aim, g); }
  }

  private updateEnemies(dt: number) {
    const W = this.world, L = this.enemies; for (const b of this.eb.values()) b.begin(); this.combat = Math.max(0, this.combat - dt * 0.12); this.sepI++;
    for (let i = L.length - 1; i >= 0; i--) {
      const e = L[i], d = e.def; e.flash = Math.max(0, e.flash - dt * 7); e.born += dt;
      if (e.dead) { e.dead += dt; e.vy -= 22 * this.grav * dt; e.y += e.vy * dt; const f = Math.exp(-(e.y > 0.05 ? 0.8 : 6) * dt); e.kx *= f; e.kz *= f; e.x += e.kx * dt; e.z += e.kz * dt; if (e.y < 0) { e.y = 0; if (e.vy < -4 && d.mass < 6) { e.vy *= -0.3; e.spinX *= 0.5; e.spinZ *= 0.5; } else { e.vy = 0; e.spinX *= 0.8; e.spinZ *= 0.8; } } if (d.boss) { const u = Math.min(1, e.dead / 0.9); e.rx = -1.45 * u * u; e.rz *= 0.9; e.y = Math.max(e.y, d.r * 0.45 * u); if (Math.random() < dt * 14) this.fx.p(e.x + rr(-2, 2), W.y(e.x, e.z) + rr(0.5, 2.5), e.z + rr(-2, 2), { v: [0, 2.5, 0], life: 1.2, s0: 0.8, s1: 2.6, c: 0x3a3430, a: 0.5, k: S.SMOKE }); } else { e.rx += e.spinX * dt; e.rz += e.spinZ * dt; } const big = d.cost >= 6, T = big ? 3.2 : 1.3, sink = Math.max(0, e.dead - T) * (big ? 1.2 : 1.6); if (e.dead > T + (big ? 2.4 : 0.8)) { L.splice(i, 1); continue; } _q.setFromEuler(_e.set(e.rx, e.face, e.rz, 'YXZ')); _m.compose(_v.set(e.x, W.y(e.x, e.z) + e.y - sink + (big ? 0 : 0.25 * Math.min(1, Math.abs(e.rx))), e.z), _q, _s.setScalar(e.scale)); this.batch(d.id).add(_m, e.walk, e.flash, 0.4, d.brain === 'stare' ? -0.5 : 0); continue; }
      if (e.burn > 0) { e.burn -= dt; e.hp -= 34 * dt; if (Math.random() < 0.35) this.fx.fire(e.x + rr(-1, 1) * d.r * 0.6, W.y(e.x, e.z) + e.y + d.h * 0.6, e.z + rr(-1, 1) * d.r * 0.6, 0.5 + d.r * 0.4); if (e.hp <= 0) { this.killEnemy(e, 0, 0, 2, e.last); continue; } }
      e.stun -= dt; if ((e.soft ?? 0) > this.time) for (let i = 0; i < 3; i++) { const a = this.time * 5 + i * 2.1; this.fx.p(e.x + Math.cos(a) * d.r, W.y(e.x, e.z) + d.h + 0.7, e.z + Math.sin(a) * d.r, { life: 0.09, s0: 0.75, c: 0xffe27a, glow: 2.5, add: true, k: S.STAR }); } if (e.stun <= 0 && !this.frozenAll) thinkEnemy(this, e, dt); else { e.vx *= 0.8; e.vz *= 0.8; } if (e.awake && Math.hypot(e.x - this.player.x, e.z - this.player.z) < 18) this.combat = Math.min(1, this.combat + dt * (0.12 + d.cost * 0.05));
      const f = Math.exp(-6 * dt); e.kx *= f; e.kz *= f; e.x += (e.vx + e.kx) * dt; e.z += (e.vz + e.kz) * dt;
      if (e.lift <= 0 && e.y > -1) { for (let j = i - 1; j >= 0; j--) { const o = L[j]; if (o.dead || (o.def.fly ? 1 : 0) !== (d.fly ? 1 : 0)) continue; const dx = e.x - o.x, dz = e.z - o.z, m = (d.r + o.def.r) * 0.92, q = dx * dx + dz * dz; if (q < m * m && q > 1e-5) { const l = Math.sqrt(q), pu = (m - l) * 0.5, a = o.def.mass / (d.mass + o.def.mass); e.x += dx / l * pu * 2 * a; e.z += dz / l * pu * 2 * a; o.x -= dx / l * pu * 2 * (1 - a); o.z -= dz / l * pu * 2 * (1 - a); } } if (!d.fly && !(d.boss && e.y < 0)) { if (d.mass > 5) { for (const p of W.near(e.x, e.z, 5)) if (p.hp < Infinity && p.col.some(c => Math.hypot(c[0] - e.x, c[1] - e.z) < c[2] + d.r * 0.9)) this.breakProp(p); } W.collide(e, Math.min(d.r, 1.2) * 0.8); } else { const D = Math.hypot(e.x, e.z); if (D > RADIUS) { e.x *= RADIUS / D; e.z *= RADIUS / D; } } }
      if (e.y < -3.4) continue; const sp = Math.hypot(e.vx, e.vz); if (!e.frozen) e.walk += dt * (sp * d.walk + 0.6); const y = W.y(e.x, e.z) + e.y, up = e.born < 0.5 && !d.boss && e.lift <= 0 && !d.fly ? (e.born * 2 - 1) * d.h : 0, hop = d.walk < 2.5 && d.id === 'flamingo' ? Math.abs(Math.sin(e.walk)) * 0.14 : 0; _q.setFromEuler(_e.set(e.rx, e.face, e.rz + (d.brain === 'stare' && !e.frozen ? Math.sin(e.walk) * 0.12 : 0), 'YXZ')); _m.compose(_v.set(e.x, y + up + hop, e.z), _q, _s.setScalar(e.scale)); this.batch(d.id).add(_m, e.walk, e.flash, e.atk, e.frozen ? -1 : 0);
    }
    for (const b of this.eb.values()) b.end();
  }

  private updatePickups(dt: number) {
    this.offer = null;
    const ks = ['loot0', 'loot1', 'loot2']; const bs = ks.map(k => this.obatch(k, 50)); bs.forEach(b => b.begin()); const bb = this.obatch('battery', 6, batGeo); bb.begin(); const p = this.player, W = this.world;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const q = this.pickups[i]; q.t -= dt; q.delay -= dt; if (q.y > 0 || q.vy > 0) { q.vy -= 20 * dt; q.y = Math.max(0, q.y + q.vy * dt); q.x += q.vx * dt; q.z += q.vz * dt; if (q.y <= 0) { q.vy = 0; W.collide(q, 0.4); } } const y = W.y(q.x, q.z) + q.y, d = Math.hypot(p.x - q.x, p.z - q.z), can = p.mode === 'ok' && q.delay <= 0;
      if (q.kind === 'schnaps') { q.obj!.position.set(q.x, y, q.z); this.fx.mark(q.x, q.z, 1.7, 0x58b8ff, 0.3, 0.5); for (const s of this.alive) { if (Math.hypot(s.x - q.x, s.z - q.z) > 1.9 || q.delay > 0 || q.val <= 0) continue; const need = s.hp < s.maxHp * 0.99 || s.stims < 3 || s.nades < (s.bot ? 4 : this.nadeCap); if (!need || s.bot && q.val < 3) continue; q.val--; q.delay = 1.3; s.hp = Math.min(s.maxHp, s.hp + 50); s.stims = Math.max(s.stims, Math.min(4, s.stims + 2)); s.nades = Math.max(s.nades, Math.min(s.bot ? 5 : this.nadeCap, s.nades + 3)); if (!s.bot) { audio.play('pickup'); this.hud.toast('Brotzeit!', q.val > 0 ? `Noch ${q.val} ${q.val === 1 ? 'Portion' : 'Portionen'}` : 'Dose leer. Bitte spülen.', 'good'); } } if (q.val <= 0) { q.obj!.scale.multiplyScalar(0.94); if (q.obj!.scale.x < 0.05) { q.obj!.removeFromParent(); this.pickups.splice(i, 1); } } continue; }
      if (q.kind === 'weapon') { if (!q.obj) { q.obj = new THREE.Mesh(this.gunG(q.w!.def.model), this.plain.mat); q.obj.castShadow = true; q.obj.scale.setScalar(1.5); this.scene.add(q.obj); } q.obj.position.set(q.x, y + 0.8 + Math.sin(this.time * 3) * 0.12, q.z); q.obj.rotation.y += dt * 2; this.fx.mark(q.x, q.z, 1.2, 0x58b8ff, 0.4, 0.6); if (q.t <= 0) { q.obj.removeFromParent(); this.pickups.splice(i, 1); } else if (can && d < 2.4 && !p.carry) { const c = p.weaps[0]; if (c.def.id === 'dienst' || c.def.id === q.w!.def.id && c.lvl < 3) { if (d < 1.6) this.takeGun(q); } else if (!this.offer || Math.hypot(this.offer.x - p.x, this.offer.z - p.z) > d) this.offer = q; } continue; }
      if (q.kind === 'antrag') { if (!q.obj) { q.obj = this.obj('antrag'); q.obj.scale.setScalar(1.25); this.scene.add(q.obj); } q.obj.position.set(q.x, y + 0.75 + Math.sin(this.time * 3 + q.x) * 0.12, q.z); q.obj.rotation.y = Math.sin(this.time * 1.6 + q.z) * 0.9; this.fx.mark(q.x, q.z, 1.2, 0xf6a3c0, 0.4, 0.6); if (can && d < 1.7) { if (this.stow(q.s!, q.val)) { audio.play('pickupBig'); this.hud.toast(q.s!.name, q.s!.desc, 'good'); q.obj.removeFromParent(); this.pickups.splice(i, 1); continue; } if (this.time > this.fullT) { this.fullT = this.time + 9; this.hud.toast('Mappe voll', 'Erst einen Antrag werfen, dann aufheben', 'warn'); } } if (q.t <= 0) { q.obj.removeFromParent(); this.pickups.splice(i, 1); } continue; }
      if (q.kind === 'battery') { _q.setFromEuler(_e.set(0, this.time, 0)); _m.compose(_v.set(q.x, y + 0.1 + Math.sin(this.time * 2) * 0.06, q.z), _q, _s.setScalar(1.3)); bb.add(_m, 0, 0.1 + 0.1 * Math.sin(this.time * 5)); this.fx.mark(q.x, q.z, 1.3, 0xffb040, 0.4, 0.6); if (can && d < 1.2 && !p.carry && p.mt > 0.3) { p.carry = true; p.tr.setBattery(batGeo()); audio.play('pickupBig'); this.pickups.splice(i, 1); this.hud.toast('Batterie im Arm', 'Kein Schießen möglich. Hechtsprung lässt sie fallen.', 'info'); } continue; }
      if (q.t <= 0) { this.pickups.splice(i, 1); continue; } if (can && d < (this.has('pfand') ? 11 : 4)) { const k = Math.min(1, dt * Math.max(3, 12 - d * 2)); q.x += (p.x - q.x) * k; q.z += (p.z - q.z) * k; if (d < 0.8) { const li = ks.indexOf(q.kind); this.gain(q.val * [1, 4, 12][li]); audio.play('loot' + li); this.pickups.splice(i, 1); if (li === 2) this.hud.toast('Goldzahn!', 'Nicht fragen, woher.', 'good'); else if (Math.random() < 0.08) this.bark(p, 'loot'); continue; } }
      _q.setFromEuler(_e.set(0, this.time * 2 + i, 0)); _m.compose(_v.set(q.x, y + 0.3 + Math.sin(this.time * 3 + i) * 0.1, q.z), _q, _s.setScalar(q.val > 1 ? 1.6 : 1.15)); bs[ks.indexOf(q.kind)].add(_m); if (Math.random() < dt * 1.5) this.fx.p(q.x + rr(-0.3, 0.3), y + rr(0.3, 1), q.z + rr(-0.3, 0.3), { v: [0, 0.6, 0], life: 0.6, s0: 0.22, s1: 0.02, c: [0xffd060, 0x60b0ff, 0xfff0a0][ks.indexOf(q.kind)], glow: 3, add: true, k: S.STAR });
    } bs.forEach(b => b.end()); bb.end();
  }
  private gunG(m: string) { return (this.player.tr as any).constructor && gunGeoRef(m); }

  private director(dt: number) {
    if (this.phase !== 'play' || this.cfg.training) return; const p = this.player, M = this.mission, F = factions[this.cfg.planet.faction], over = this.time > 420 ? 1.7 : 1;
    for (const n of this.nests) { if (!n.alive) continue; const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < 13) n.seen = true; if (d > 30) continue; n.t -= dt; if (n.t <= 0) { n.t = rr(4.5, 8) / Math.sqrt(this.mul) ; const k = this.spawnGroup(n.x + rr(-1, 1), n.z + 2, 1 + this.mul * 1.6, true, 1.5); if (k) this.fx.dust(n.x, n.z + 2, 5, 2); } }
    this.patrolT -= dt; if (this.patrolT <= 0) { this.patrolT = rr(17, 27) / Math.sqrt(this.mul * over); const q = this.offscreenPoint(20, 30); if (q) this.spawnGroup(q.x, q.z, 3 + 5 * this.mul, true, 3); }
    if (this.goldT > 0 && (this.goldT -= dt) <= 0) { const q = this.offscreenPoint(14, 20); if (this.mission.exitOpen) void 0; else if (!q || !this.spawnEnemy('goldgnome', q.x, q.z)) this.goldT = 4; else { this.hud.toast('Steuerflüchtling gesichtet', 'Goldener Zwerg mit Geldsack. Hinterher!', 'good'); audio.say('goldgnome'); } }
    this.disaster(p); this.colleagueCalls(dt, p); if (this.time - this.alarmAt < 3) this.actT = Math.max(this.actT, 5); if (!this.act && this.ev !== 1 && !this.cfg.first && (this.actT -= dt) <= 0 && p.mode === 'ok' && !M.focus && !this.bossE && (M.busSt === 0 || (M.busSt === 1 && M.busT > 13))) { this.actT = rr(58, 80); this.act = new Act(this, p.x + rr(-2, 2), p.z + rr(-2, 2), rr(-0.7, 0.7) + (this.b.id !== 'bescherung' && Math.random() < 0.5 ? Math.PI / 2 : 0)); } if (this.ev === 1 || M.busSt > 0) this.breachT = Math.max(this.breachT, 12);
    this.breachT -= dt * (0.45 + this.combat * 0.8); if (this.breachT <= 0 && p.mode === 'ok') { this.breachT = rr(52, 75) / Math.sqrt(this.mul * over); this.breach(); } void M; void F;
  }
  /** once per mission everything comes at the same time, and for as long as it lasts no request is used up */
  private disaster(p: Soldier) {
    const c = this.cfg; if (this.mission.objs.some(o => o.kind === 'boss' && !o.done && Math.hypot(o.x - p.x, o.z - p.z) < 22) || this.ev || this.act || c.first || this.time < this.evAt || this.mission.exitOpen || this.bossE || this.mission.focus || p.mode !== 'ok') return;
    this.ev = 1; this.alarmAt = this.time; this.evKills = this.stats.kills; const extra = c.diff < 6 ? 14 : 8, a0 = rr(0, 6.28), big = c.diff > 1; const rumble = (n: number) => { this.shake(0.12 + n * 0.03); if (n < 12) this.later(0.2, () => rumble(n + 1)); }; rumble(0); audio.play('gong'); audio.play('horn'); this.maxEnemies += extra;
    const tell = () => { if (this.mission.focus) return this.later(0.5, tell); this.hud.alarm('GROSSSCHADENSLAGE'); audio.say('gross'); audio.play('alarm'); }; this.later(1.0, tell);
    for (let i = 0; i < (big ? 3 : 2); i++) this.later(1.6 + i * 2, () => { const a = a0 + i * 2.09, q = { x: this.player.x + Math.cos(a) * 13, z: this.player.z + Math.sin(a) * 13 }, d = Math.hypot(q.x, q.z), R = RADIUS - 4; if (d > R) { q.x *= R / d; q.z *= R / d; } this.world.collide(q, 1); this.breach(big && c.diff < 6 ? 3 : 2, q, true); });
    this.later(3.6, () => { while (this.slots.filter(q => q).length < 2) this.stow(this.rollStrat(), 1); this.freeT = this.time + 23; this.lockT = [0, 0, 0]; this.hud.toast('Alles sofort bewilligt', 'Der Prüfer ist geflohen. Anträge nutzen sich nicht ab!', 'good'); audio.play('codeok'); });
    this.later(26, () => { this.ev = 2; this.maxEnemies -= extra; const n = this.stats.kills - this.evKills; this.note(7, `Großschadenslage. ${n} ${n === 1 ? 'Vorgang' : 'Vorgänge'} in 26 Sekunden.`); const q = this.player; if (this.phase !== 'play' || q.mode !== 'ok') return; this.dropLoot(q.x, q.z - 1.5, 6, 0.6); this.hud.toast('Lage bereinigt', 'Schaden: ja.', 'win'); audio.play('objective'); });
  }
  /** colleagues have a clipboard too, and did not finish the course */
  private colleagueCalls(dt: number, p: Soldier) {
    this.callT -= dt; if (this.callT > 0 || p.mode !== 'ok' || this.strikes.length > 1) return; this.callT = 1; const s = pickOne(this.soldiers.filter(q => q.bot && q.mode === 'ok' && !q.carry)); if (!s) return;
    const near = this.enemies.filter(e => !e.dead && e.awake && !e.def.fly && Math.hypot(e.x - p.x, e.z - p.z) < 15); const mid = near.find(e => near.filter(o => Math.hypot(o.x - e.x, o.z - e.z) < 4).length >= 4 && Math.hypot(e.x - s.x, e.z - s.z) > 6 && Math.hypot(e.x - s.x, e.z - s.z) < 18); if (!mid) return;
    this.callT = rr(26, 38); const oops = !this.cfg.first && Math.random() < 0.1 - s.skill * 0.03, st = strats[Math.random() < 0.6 ? 'ordnungsruf' : 'luftpost']; const x = oops ? p.x + rr(-1.5, 1.5) : mid.x + mid.vx, z = oops ? p.z + rr(-1.5, 1.5) : mid.z + mid.vz; if (!oops && Math.hypot(x - p.x, z - p.z) < (st.id === 'luftpost' ? 8.5 : 6)) { this.callT = 3; return; }
    s.throwT = 0.35; s.aim = s.face = Math.atan2(x - s.x, z - s.z); this.throwAt('beacon', s.x, this.world.y(s.x, s.z) + 1.6, s.z, x, z, s, { strat: { ...st, delay: 2.4 } }); audio.play('throw', { x: s.x, z: s.z }); this.bark(s, oops ? 'oops' : 'call', true);
  }
  breach(n = 3, at?: { x: number; z: number }, quiet = false) {
    if (this.cfg.twist === 'doppelt' && !at) { const p = this.offscreenPoint(10, 15); if (p) this.later(1.2, () => this.breach(Math.max(1, n - 1), p, true)); }
    const f = this.guest && Math.random() < 0.5 ? this.guest : this.cfg.planet.faction, q = at ?? this.offscreenPoint(10, 15) ?? this.offscreenPoint(16, 24); if (!q) return; if (quiet || this.time - this.alarmAt < 40) audio.play('alarm', { vol: 0.35 }); else { this.alarmAt = this.time; this.hud.alarm({ krabbler: 'KRABBLER-DURCHBRUCH', geraete: 'PAKETLIEFERUNG (FEINDLICH)', zwerge: 'ZWERGENAUFSTAND' }[f]); audio.say('breach_' + f); audio.play('alarm'); }
    for (let w = 0; w < n; w++) this.later(1.4 + w * 2.6, () => { if (f === 'geraete') { this.parcel(q.x + rr(-3, 3), q.z + rr(-3, 3), 4 + this.mul * 3); } else { for (let i = 0; i < 8; i++) this.fx.dust(q.x + rr(-1.5, 1.5), q.z + rr(-1.5, 1.5), 2, 3, 1.4); this.fx.chunk(q.x, this.world.y(q.x, q.z), q.z, 10, this.b.ground[2], 0.25, 7, 1.6); audio.play('breach', { x: q.x, z: q.z }); this.shake(0.25); this.only = f; this.spawnGroup(q.x, q.z, 4 + this.mul * 3.4, true, 2.2); this.only = null; } });
    if (f !== 'geraete') { this.fx.decal(q.x, q.z, 6, 0x15100c, 0.8); const T = this.time; const rumble = () => { if (this.time - T > 7) return; this.fx.dust(q.x + rr(-2, 2), q.z + rr(-2, 2), 2, 1.5, 1.2); this.fx.p(q.x, this.world.y(q.x, q.z) + 0.5, q.z, { v: [rr(-1, 1), rr(3, 7), rr(-1, 1)], life: 1.2, s0: 1, s1: 3, c: f === 'krabbler' ? 0xd87a2a : 0xe05aa0, a: 0.5, k: S.SMOKE }); this.later(0.12, rumble); }; rumble(); }
  }
  parcels: { x: number; z: number; y: number; b: number; obj: THREE.Mesh }[] = [];
  parcel(x: number, z: number, b: number) { const o = this.obj('parcel'); this.scene.add(o); const p = { x, z }; this.world.collide(p, 1.2); this.parcels.push({ x: p.x, z: p.z, y: 26, b, obj: o }); audio.play('whistle', { x: p.x, z: p.z, vol: 0.35, rate: 1.25 }); }
  private updateParcels(dt: number) { for (let i = this.parcels.length - 1; i >= 0; i--) { const p = this.parcels[i]; p.y -= dt * 22; const g = this.world.y(p.x, p.z); this.fx.mark(p.x, p.z, 1.8, 0xff4a3a, clamp(1 - p.y / 26, 0, 1)); if (p.y <= 0) { p.obj.removeFromParent(); this.parcels.splice(i, 1); this.fx.chunk(p.x, g + 0.8, p.z, 14, 0xb98a55, 0.4, 6); this.fx.dust(p.x, p.z, 8, 3, 1.2); audio.play('break', { x: p.x, z: p.z }); this.shake(0.2); this.spawnGroup(p.x, p.z, p.b, true, 1.2); } else { p.obj.position.set(p.x, g + p.y, p.z); p.obj.rotation.y += dt * 2; } } }

  private supply(dt: number) {
    for (let i = 0; i < 3; i++) this.lockT[i] = Math.max(0, this.lockT[i] - dt); if (this.phase !== 'play') return; if (!this.cfg.training) this.giftT += dt; const p = this.player;
    if (p.nades < this.nadeCap && p.mode !== 'dead' && p.mode !== 'pod') { if ((this.nadeT += dt * (1 + 0.4 * this.has('granaten'))) > 13) { this.nadeT = 0; p.nades++; audio.play('swap', { vol: 0.5 }); } } else this.nadeT = 0;
  }
  /** 0 ready, 1 just used, while everything is free */
  lock(i: number) { return this.lockT[i]; }

  update(rdt: number) {
    this.promote(); if (this.choice) { audio.listener(this.cam.x, this.cam.z, this.player); return; } if (this.slow > 0) { this.slow -= rdt; } const dt = Math.min(rdt, 0.05) * (this.slow > 0 ? 0.35 : 1); this.time += dt; this.phaseT += dt; this.fx.beginFrame();
    for (let i = this.timers.length - 1; i >= 0; i--) if ((this.timers[i].t -= dt) <= 0) { const f = this.timers[i].f; this.timers.splice(i, 1); f(); }
    this.supply(dt); if (this.streakT > 0 && (this.streakT -= dt) <= 0) this.streak = 0;
    this.flowT -= dt; if (this.flowT <= 0) { this.flowT = 0.22; this.world.computeFlow(this.player.x, this.player.z); }
    if (this.night > 0) { this.night -= dt; const k = clamp(Math.min(this.night, 3.4 - this.night) * 2, 0, 1); this.R.grade({ ...this.b.grade, exposure: this.b.grade.exposure * (1 - 0.78 * k) }); }
    this.beamOn = false; this.director(dt); this.updatePods(dt); this.playerControl(dt); for (const s of this.soldiers) { if (s.bot) this.botControl(s, dt); this.updateSoldier(s, dt); } if (!this.beamOn) audio.stopLoop();
    if (this.hud.aim) { const a = this.hud.aim; this.fx.mark(a.x, a.z, a.r, a.c, 0.02, 1); this.hud.aim = null; } if (this.phase === 'play' && (this.player.mode === 'ok' || this.player.mode === 'dive')) this.fx.mark(this.player.x, this.player.z, 0.95, 0xffffff, 0, 1);
    this.updateEnemies(dt); this.updateBullets(dt); this.updateThrown(dt); if (this.act?.update(dt)) this.act = null; this.updateParcels(dt); for (let i = this.strikes.length - 1; i >= 0; i--) { const s = this.strikes[i]; s.t += dt; const k = this.stats.kills; this.running = s; const over = runStrike(this, s, dt); this.running = null; s.kills = (s.kills ?? 0) + this.stats.kills - k; if (over) { this.strikes.splice(i, 1); if (s.kills > 14 && s.own && !s.own.bot) this.feats.add('mass'); if (s.kills > 6 && s.own) this.note(2 + s.kills * 0.1, `„${s.s.name}“ von ${s.by} erledigt ${s.kills} Vorgänge auf einmal.`); } }
    for (let i = this.turrets.length - 1; i >= 0; i--) if (updateTurret(this, this.turrets[i], dt)) this.turrets.splice(i, 1); this.updateMines(); this.updatePickups(dt); this.mission.update(dt);
    if (this.phase === 'over' && this.phaseT > 2.4) this.finish(false); this.soldiers.forEach((s, i) => this.world.push(i, s.x, s.z, s.mode === 'pod' ? 0 : 1.1)); let gi = this.soldiers.length; for (const e of this.enemies) if (gi < 8 && !e.dead && e.y < 1 && (e.def.r > 0.8 || gi < 6)) this.world.push(gi++, e.x, e.z, e.def.r * 1.4 + 0.3); while (gi < 8) this.world.push(gi++, 0, 0, 0);
    this.camera(rdt); this.weather(dt); this.world.update(dt, this.cam.x, this.cam.z); this.fx.update(dt, this.R.cam); this.hit = Math.max(0, this.hit - rdt * 0.9); audio.listener(this.cam.x, this.cam.z, this.player);
  }
  private updateMines() { const b = this.obatch('brick', 60); b.begin(); const cols = [0]; void cols; for (let i = this.mines.length - 1; i >= 0; i--) { const m = this.mines[i], y = this.world.y(m.x, m.z); let hit = false; for (const e of this.enemies) if (!e.dead && e.y < 0.6 && e.y > -1 && Math.hypot(e.x - m.x, e.z - m.z) < e.def.r + 0.2) { hit = true; break; } if (!hit) for (const s of this.soldiers) if (s.mode === 'ok' && s.inv <= 0 && Math.hypot(s.x - m.x, s.z - m.z) < 0.4) { hit = true; break; } if (hit) { this.mines.splice(i, 1); this.explode(m.x, m.z, 1.9, 130, this.player, { cause: 'bricks' }); this.fx.chunk(m.x, y + 0.2, m.z, 4, m.c, 0.18, 5); continue; } _m.makeRotationY(m.x * 7).setPosition(m.x, y, m.z); b.add(_m, 0, 0, 0, 0); (b.mesh.instanceColor ??= new THREE.InstancedBufferAttribute(new Float32Array(180), 3)); b.mesh.setColorAt(b.n - 1, _col.setHex(m.c)); b.mesh.instanceColor.needsUpdate = true; } b.end(); }

  private camera(dt: number) {
    const c = this.cam, p = this.player, I = this.intent; let tx = p.x, tz = p.z, zoom = 1; const pod = this.steerPod; let ty = this.world.y(p.x, p.z);
    if (pod) { tx = pod.x; tz = pod.z; zoom = 1.0; ty = this.world.y(tx, tz); } if (this.mission.focus) { tx = this.mission.focus.x; tz = this.mission.focus.z; zoom = this.mission.focus.zoom; ty = this.world.y(tx, tz); } const boot = this.strikes.find(k => k.s.id === 'stiefel' && k.t > k.T - 0.7 && k.t < k.T + 1.6); if (boot && !pod && !this.mission.focus) { tx = (tx + boot.x) / 2; tz = (tz + boot.z) / 2; zoom = 1.4; }
    const lx = p.firing && !pod ? Math.sin(p.aim) * 2.6 : I.mx * 1.6, lz = p.firing && !pod ? Math.cos(p.aim) * 2.0 : I.mz * 1.2; c.lx += (lx - c.lx) * Math.min(1, 3 * dt); c.lz += (lz - c.lz) * Math.min(1, 3 * dt); if (this.bossE && !this.mission.focus && Math.hypot(this.bossE.x - p.x, this.bossE.z - p.z) < 22) zoom = this.bossE.def.id === 'gnomeking' ? 1.3 : 1.18; else if (this.act && !this.mission.focus && !pod) zoom = 1.28;
    const k = 1 - Math.exp(-7 * dt); c.x += (tx - c.x) * k; c.z += (tz - c.z) * k; c.zoom += (zoom - c.zoom) * (1 - Math.exp(-2.6 * dt)); c.shake = Math.max(0, c.shake - dt * 2.2); const sh = c.shake * c.shake * 0.75, t = this.time * 60; const asp = this.R.w / this.R.h, D = 23.5 * c.zoom * (asp < 1.7 ? 1.1 : 1); const cx = c.x + (this.mission.focus ? 0 : c.lx) + Math.sin(t * 1.1) * sh, cz = c.z + (this.mission.focus ? 0 : c.lz) + Math.cos(t * 1.37) * sh; const y = ty * 0.6; const C = this.R.cam; const up = pod && pod.y > 3 ? pod.y - 3 : 0, hi = Math.min(1, up / 30); C.position.set(cx, y + D * (0.80 + hi * 0.1) + up, cz + D * 0.6 * (1 - hi * 0.62)); C.lookAt(cx, y + 0.4 + up, cz - 0.4);
    const F = this.R.scene.fog as THREE.Fog; F.near = this.b.fogNear + (c.zoom - 1) * 24 + up * 0.5; F.far = this.b.fogFar + (c.zoom - 1) * 24 + up * 1.5;
    if (up > 0 && pod) for (let i = 0; i < 3; i++) this.fx.p(pod.x + rr(-9, 9), pod.y + rr(-12, 4), pod.z + rr(-8, 8), { v: [0, 26, 0], life: 0.7, s0: rr(1, 3.2), c: 0xffffff, a: 0.16, k: S.SMOKE }); C.rotation.z += Math.sin(t * 0.9) * sh * 0.02; C.updateMatrixWorld();
    const sc = this.R.sun.shadow.camera, q = 21 * Math.max(1, c.zoom * 0.95); if (Math.abs(sc.right - q) > 1) { sc.left = -q; sc.right = q; sc.top = q * 0.95; sc.bottom = -q * 0.95; sc.updateProjectionMatrix(); }
  }
  private weather(dt: number) { const b = this.b, w = b.weather, n = { pollen: 5, sand: 16, snow: 30, ember: 22, dust: 7 }[w] * this.fx.density * dt; let k = n + (this.wacc ?? 0); while (k >= 1) { k--; const x = this.cam.x + rr(-19, 19), z = this.cam.z + rr(-14, 11), y = this.world.y(x, z); if (w === 'snow') this.fx.p(x, y + rr(5, 11), z, { v: [-1.2, -2.4, 0.6], life: 3.4, s0: rr(0.1, 0.2), c: b.weatherCol, a: 0.8, k: S.DOT }); else if (w === 'ember') this.fx.p(x, y + rr(0, 2), z, { v: [rr(0.5, 2), rr(1, 3), rr(-1, 0)], life: rr(1.5, 3), s0: rr(0.08, 0.2), s1: 0.02, c: b.weatherCol, glow: 5, add: true }); else if (w === 'sand') this.fx.p(x - 6, y + rr(0.1, 1.5), z, { v: [rr(6, 11), 0.1, rr(1, 2)], life: 1.6, s0: rr(1, 2.6), c: b.weatherCol, a: 0.1, k: S.SMOKE }); else this.fx.p(x, y + rr(0.6, 5), z, { v: [rr(0.1, 0.7), rr(-0.15, 0.2), rr(-0.3, 0.3)], life: 5, s0: rr(0.07, 0.15), c: b.weatherCol, glow: 1.6, a: 0.7, add: true }); } this.wacc = k; } private wacc = 0;

  finish(won: boolean) { if (this.phase === 'over' && (this as any)._fin) return; (this as any)._fin = true; this.phase = 'over'; const s = this.stats, M = this.mission, stranded = !this.cfg.training && M.exitOpen && M.busSt !== 4 ? (this.ended || (this.player.mode === 'dead' && this.lives <= 0) ? 'dead' as const : 'alive' as const) : undefined; won ||= !!stranded; this.hud.end({ won, stranded, log: this.log, feats: [...this.feats], time: this.time, kills: s.kills, deaths: s.deaths, shots: Math.round(s.shots), hits: Math.round(s.hits), ff: s.ff, gun: won && !stranded && !this.cfg.training && this.player.weaps[0].def.id !== 'dienst' ? { id: this.player.weaps[0].def.id, lvl: this.player.weaps[0].lvl } : null, corks: this.corks, level: this.level, nests: s.nests, stratUses: s.strats, mainDone: this.mission.mainDone(), mainTotal: this.mission.mainTotal(), diff: this.cfg.diff, planet: this.cfg.planet.id, type: this.cfg.type, dead: s.dead }); }
  dispose() { audio.stopLoop(); for (const b of [...this.eb.values(), ...this.ob.values()]) b.dispose(); for (const s of this.soldiers) s.tr.remove(); this.mission.dispose(); for (const t of this.turrets) if (t.kind === 'glocke') { const m = t.obj.children[0] as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); } this.world.dispose(); this.scene.removeFromParent(); this.R.scene.remove(this.scene); this.fx.beginFrame(); this.fx.ps.length = 0; this.fx.chunks.length = 0; this.fx.decals.count = 0; this.fx.update(0, this.R.cam); }
}
const _col = new THREE.Color();
import { props } from '../gfx/props'; import { gunGeo as gunGeoRef } from '../gfx/trooper';
const propCol = (k: string) => props[k]?.deb ?? 0x888888;
let _bat: THREE.BufferGeometry | null = null; const batGeo = () => (_bat ??= battery());
export const strikeR = (id: string) => ({ ordnungsruf: 4, luftpost: 5, grillanzuender: 5, hagel: 8.5, lupe: 5, abfluss: 6, stiefel: 7, bausteine: 5 } as Record<string, number>)[id] ?? 0;
