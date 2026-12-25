import type * as THREE from 'three';
import type { Trooper } from '../gfx/trooper';
import type { Weapon, EnemyDef, Strat, Planet, MissionType } from './data';

/** lvl 1 to 3: finding the same model again makes it better */
export interface Weap { def: Weapon; mag: number; lvl: number }
/** a request in the folder and how often it can be used */
export interface Slot { s: Strat; n: number }
export interface Soldier {
  id: number; name: string; bot: boolean; x: number; z: number; y: number; vx: number; vz: number; face: number; aim: number; mx: number; mz: number;
  hp: number; maxHp: number; stims: number; nades: number; weaps: Weap[]; cur: number; cool: number; reload: number; reloadMax: number; firing: boolean;
  mode: 'ok' | 'dive' | 'tumble' | 'dead' | 'pod' | 'gone'; mt: number; kvx: number; kvz: number; vy: number; inv: number; drink: number; throwT: number; burn: number; slow: number; hookT: number; carry: boolean;
  tr: Trooper; respawn: number; barkT: number; think: number; tgt: Enemy | null; ox: number; oz: number; step: number; diveCd: number; hurtT: number; skill: number; stuck: number; lastKill: number; since: number;
}
export interface Enemy {
  id: number; def: EnemyDef; x: number; z: number; y: number; vx: number; vz: number; kx: number; kz: number; vy: number; hp: number; maxHp: number; face: number; walk: number; flash: number; atk: number; cd: number; st: number; t: number; tx: number; tz: number;
  dead: number; spinX: number; spinZ: number; rx: number; rz: number; burn: number; stun: number; frozen: boolean; awake: boolean; tgt: Soldier | null; born: number; side: number; phase: number; hook: Soldier | null; charging: boolean; boom: number; scale: number; lift: number; think: number; last: Soldier | null; q: number; hits?: Record<number, number>; soft?: number;
}
export interface Bullet { x: number; z: number; rel: number; vx: number; vz: number; vr: number; life: number; dmg: number; pen: number; pierce: number; knock: number; own: Soldier | null; foe: boolean; col: number; kind: 'bullet' | 'rocket' | 'flame' | 'staple' | 'orb'; hit: number[]; blast: number; w: number; t: number; src?: string; sx?: number; sz?: number }
export interface Thrown { kind: 'nade' | 'beacon' | 'acid' | 'toast' | 'mortar' | 'ball' | 'weapon'; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; own: Soldier | null; strat?: Strat; tx: number; tz: number; r: number; dmg: number; rot: number; ang: number; T: number }
export interface Strike { s: Strat; x: number; z: number; ang: number; t: number; T: number; n: number; own: Soldier | null; x2: number; z2: number; mesh?: THREE.Object3D; snd?: any; /** colleagues who are not looking up */ blind?: number[]; kills?: number; /** name of the thrower, who may be replaced before it ends */ by?: string }
export interface Turret { kind: 'sprenger' | 'boeller' | 'fliegenfalle' | 'glocke'; x: number; z: number; hp: number; life: number; aim: number; cool: number; obj: THREE.Object3D; gun?: THREE.Object3D; own: Soldier | null; y: number }
export interface Pickup { kind: 'loot0' | 'loot1' | 'loot2' | 'schnaps' | 'weapon' | 'battery' | 'antrag'; x: number; z: number; y: number; vy: number; vx: number; vz: number; t: number; val: number; w?: Weap; s?: Strat; obj?: THREE.Object3D; delay: number }
export interface Nest { x: number; z: number; alive: boolean; main: boolean; t: number; obj: THREE.Object3D; hp: number; r: number; seen: boolean }
export interface Pod { x: number; z: number; y: number; vy: number; who: Soldier | null; strat?: Strat; obj: THREE.Object3D; landed: number; steer: boolean; lid?: THREE.Object3D; smokeT: number }
export interface Loadout { suit: string; cape: string }
export interface MissionCfg { planet: Planet; type: MissionType; diff: number; seed: number; loadout: Loadout; /** decides what can be found */ rank: number; /** brought along from the last mission */ gun?: { id: string; lvl: number } | null; bots: number; training?: boolean; auto?: boolean; twist?: string; /** very first mission: the ministry lends the boot */ first?: boolean }
export interface Intent { mx: number; mz: number; aiming: boolean; ax: number; az: number; fire: boolean; autoAim: boolean }
export interface Result { won: boolean; time: number; kills: number; deaths: number; shots: number; hits: number; ff: number; /** weapon in hand when the bus left */ gun: { id: string; lvl: number } | null; corks: number; level: number; nests: number; stratUses: number; mainDone: number; mainTotal: number; diff: number; planet: string; type: MissionType; dead: string[]; /** job done, bus missed */ stranded?: 'alive' | 'dead'; log: Note[]; feats: string[] }
/** one line of the report: time, weight, text */
export interface Note { t: number; w: number; s: string }
