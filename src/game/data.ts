import type { Result } from './types';
import type { Save } from '../save';
export type Faction = 'krabbler' | 'geraete' | 'zwerge';
export type Dir = 'U' | 'D' | 'L' | 'R';

// ------------------------------------------------------------------ weapons
export interface Weapon {
  id: string; name: string; model: string; desc: string; slot: 'primary' | 'support';
  dmg: number; rpm: number; mag: number; reserve: number; reload: number; spread: number; range: number; pen: number; speed: number; pellets: number; pierce: number;
  knock: number; sfx: string; col: number; shake: number; price: number; rank: number;
  kind: 'bullet' | 'rocket' | 'flame' | 'beam'; blast?: number; auto?: boolean;
}
const W = (o: Partial<Weapon> & Pick<Weapon, 'id' | 'name' | 'model' | 'desc'>): Weapon => ({ slot: 'primary', dmg: 20, rpm: 600, mag: 30, reserve: 6, reload: 1.6, spread: 0.04, range: 19, pen: 1, speed: 46, pellets: 1, pierce: 0, knock: 1, sfx: 'rifle', col: 0xffd070, shake: 0.06, price: 0, rank: 0, kind: 'bullet', ...o });
export const weapons: Record<string, Weapon> = Object.fromEntries([
  W({ id: 'dienst', name: 'Dienstgewehr 08/15', model: 'rifle', desc: 'Der Standard. Wörtlich.', dmg: 21, rpm: 560, mag: 36 }),
  W({ id: 'tacker', name: 'Tacker „Heftig“', model: 'tacker', desc: 'Heftet Gegner ab. Schnell, laut, keine Rückgabe.', dmg: 13, rpm: 980, mag: 60, spread: 0.1, range: 14, reload: 1.3, col: 0xdfe8ff, sfx: 'tacker', shake: 0.04, price: 60, rank: 1 }),
  W({ id: 'familie', name: 'Familienpackung', model: 'shotgun', desc: 'Neun Kugeln für die ganze Verwandtschaft.', dmg: 17, pellets: 9, rpm: 105, mag: 8, spread: 0.24, range: 12, reload: 2.1, knock: 5, sfx: 'shotgun', shake: 0.28, col: 0xffb050, price: 90, rank: 2 }),
  W({ id: 'rotstift', name: 'Rotstift', model: 'marksman', desc: 'Streicht Stellen. Durchdringt Panzer und Budgets.', dmg: 82, rpm: 115, mag: 12, spread: 0.005, range: 26, pen: 2, pierce: 2, speed: 70, reload: 1.9, knock: 3, sfx: 'marksman', shake: 0.2, col: 0xff5a4a, price: 140, rank: 4 }),
  W({ id: 'leuchte', name: 'Taschenlampe, sehr hell', model: 'beam', desc: 'Dauerstrahl. Überhitzt statt nachzuladen.', dmg: 9, rpm: 1200, mag: 100, reserve: 99, reload: 2.2, spread: 0, range: 16, pen: 2, kind: 'beam', sfx: 'beam', shake: 0.02, col: 0x9af4ff, price: 180, rank: 6 }),
  W({ id: 'mg', name: 'MG „Laubsauger“', model: 'mg', slot: 'support', desc: 'Laut, rücksichtslos, vor 8 Uhr verboten.', dmg: 25, rpm: 900, mag: 150, reserve: 1, reload: 3.4, spread: 0.08, range: 22, pen: 2, knock: 2, sfx: 'mg', shake: 0.12, col: 0xffa040 }),
  W({ id: 'rakete', name: 'Silvesterrakete', model: 'rocket', slot: 'support', desc: 'Restbestand. Anwohner wurden informiert.', dmg: 520, rpm: 60, mag: 1, reserve: 5, reload: 1.9, spread: 0.01, range: 30, pen: 3, speed: 24, kind: 'rocket', blast: 3.4, sfx: 'rocket', shake: 0.5 }),
  W({ id: 'flamme', name: 'Unkrautbrenner', model: 'flame', slot: 'support', desc: 'Laut Packung nicht für Lebewesen geeignet.', dmg: 9, rpm: 1100, mag: 160, reserve: 1, reload: 2.8, spread: 0.18, range: 8, pen: 2, speed: 15, kind: 'flame', pierce: 9, sfx: 'flame', shake: 0.03, knock: 0.3 }),
].map(w => [w.id, w]));

// ------------------------------------------------------------------ stratagems: "Anträge"
export interface Strat { id: string; name: string; code: Dir[]; cd: number; delay: number; desc: string; price: number; rank: number; icon: string; group: 'orbital' | 'luft' | 'geraet' | 'waffe' | 'basis'; col: string; uses?: number }
const C = (s: string) => s.split('') as Dir[];
export const strats: Record<string, Strat> = Object.fromEntries(([
  { id: 'brotzeit', name: 'Brotzeit', code: C('DDUR'), cd: 70, delay: 3, desc: 'Brotdose mit Munition, Granaten und Kurzen. Steht jedem zu.', price: 0, rank: 0, icon: 'box', group: 'basis', col: '#58b8ff' },
  { id: 'ordnungsruf', name: 'Ordnungsruf', code: C('RRU'), cd: 38, delay: 1.6, desc: 'Ein einzelner, sehr deutlicher Einschlag aus dem Orbit.', price: 0, rank: 0, icon: 'bolt', group: 'orbital', col: '#ff5a3c' },
  { id: 'luftpost', name: 'Luftpost', code: C('URDR'), cd: 34, delay: 1.5, desc: 'Fünf Pakete in einer Reihe. Zustellung ohne Klingeln.', price: 0, rank: 0, icon: 'plane', group: 'luft', col: '#ff5a3c' },
  { id: 'sprenger', name: 'Rasensprenger', code: C('DURUL'), cd: 85, delay: 2.5, desc: 'Automatisches Geschütz. Kennt keine Nachbarn, nur Ziele.', price: 40, rank: 1, icon: 'turret', group: 'geraet', col: '#6fd06a' },
  { id: 'mg', name: 'MG „Laubsauger“', code: C('DLDUR'), cd: 100, delay: 2.5, desc: 'Schwere Waffe in der Dose. Der Vorbesitzer braucht sie nicht mehr.', price: 40, rank: 1, icon: 'gun', group: 'waffe', col: '#58b8ff' },
  { id: 'grillanzuender', name: 'Grillanzünder', code: C('URDU'), cd: 42, delay: 1.5, desc: 'Eine Wand aus Feuer. Abstand halten, Würstchen bereithalten.', price: 70, rank: 2, icon: 'flame', group: 'luft', col: '#ff5a3c' },
  { id: 'bausteine', name: 'Bausteine', code: C('DLUU'), cd: 60, delay: 2, desc: 'Verstreut kleine bunte Steine. In 40 Staaten geächtet, bei uns ab 4 Jahren.', price: 60, rank: 2, icon: 'brick', group: 'geraet', col: '#6fd06a' },
  { id: 'rakete', name: 'Silvesterrakete', code: C('DDLUR'), cd: 110, delay: 2.5, desc: 'Panzerbrechend und ein bisschen festlich.', price: 90, rank: 3, icon: 'rocket', group: 'waffe', col: '#58b8ff' },
  { id: 'hagel', name: 'Hagelschaden', code: C('RDULR'), cd: 78, delay: 2, desc: 'Zweiundzwanzig Granaten, grob in die richtige Richtung. Nicht versichert.', price: 110, rank: 3, icon: 'hail', group: 'orbital', col: '#ff5a3c' },
  { id: 'fliegenfalle', name: 'Fliegenfalle', code: C('DURLU'), cd: 95, delay: 2.5, desc: 'Blaues Licht, das brutzelt. Auch bei dir.', price: 120, rank: 4, icon: 'zap', group: 'geraet', col: '#6fd06a' },
  { id: 'flamme', name: 'Unkrautbrenner', code: C('DLUDU'), cd: 100, delay: 2.5, desc: 'Für hartnäckiges Unkraut mit sechs Beinen.', price: 120, rank: 4, icon: 'flame', group: 'waffe', col: '#58b8ff' },
  { id: 'glocke', name: 'Käseglocke', code: C('DDLR'), cd: 75, delay: 1.2, desc: 'Schutzkuppel. Gegner müssen raus, drinnen heilt man. Der Geruch bleibt in der Uniform.', price: 130, rank: 5, icon: 'dome', group: 'geraet', col: '#6fd06a' },
  { id: 'lupe', name: 'Die Lupe', code: C('RDLU'), cd: 110, delay: 2, desc: 'Gebündeltes Sonnenlicht aus dem Orbit. Kindheitserinnerungen inklusive.', price: 180, rank: 6, icon: 'lens', group: 'orbital', col: '#ff5a3c' },
  { id: 'boeller', name: 'Böllerwerfer', code: C('DURRD'), cd: 100, delay: 2.5, desc: 'Mörsergeschütz. Trifft alles, auch das Richtige.', price: 160, rank: 6, icon: 'mortar', group: 'geraet', col: '#6fd06a' },
  { id: 'abfluss', name: 'Abfluss', code: C('RUDDL'), cd: 90, delay: 1.6, desc: 'Saugt alles in ein Loch. Wohin, klärt eine Kommission.', price: 200, rank: 8, icon: 'drain', group: 'orbital', col: '#ff5a3c' },
  { id: 'stiefel', name: 'Der Stiefel', code: C('DUUDLR'), cd: 75, delay: 2.6, desc: 'Größe 46, linker Fuß. Der Völkerrechtler ist im Urlaub.', price: 260, rank: 10, icon: 'boot', group: 'orbital', col: '#ff5a3c' },
] as Strat[]).map(s => [s.id, s]));

// ------------------------------------------------------------------ enemies
export type Brain = 'melee' | 'spit' | 'leap' | 'fly' | 'charge' | 'roll' | 'boom' | 'shoot' | 'sniper' | 'mortar' | 'hook' | 'stare' | 'flee' | 'shield' | 'stalk' | 'mole' | 'vacuum' | 'king';
export interface EnemyDef {
  id: string; name: string; hp: number; speed: number; r: number; h: number; dmg: number; range: number; rate: number;
  /** armour: shots with lower pen bounce off the front */
  armor: number; brain: Brain; scale: number; cost: number; goo: number; mass: number; walk: number; fly?: number; boss?: boolean; back?: boolean; max: number;
}
const E = (o: Partial<EnemyDef> & Pick<EnemyDef, 'id' | 'name'>): EnemyDef => ({ hp: 40, speed: 4, r: 0.6, h: 1, dmg: 8, range: 1.5, rate: 1, armor: 0, brain: 'melee', scale: 1, cost: 1, goo: 0xb8d83a, mass: 1, walk: 3.2, max: 60, ...o });
export const enemies: Record<string, EnemyDef> = Object.fromEntries([
  E({ id: 'ant', name: 'Ameise', hp: 34, speed: 4.7, dmg: 8 }),
  E({ id: 'fireant', name: 'Feuerameise', hp: 60, speed: 5.4, dmg: 13, scale: 1.12, cost: 2, goo: 0xff9a2a }),
  E({ id: 'stinkbug', name: 'Stinkwanze', hp: 85, speed: 2.7, dmg: 20, range: 13, rate: 0.36, brain: 'spit', cost: 3, scale: 1.05 }),
  E({ id: 'spider', name: 'Hüpfspinne', hp: 95, speed: 4.2, dmg: 20, range: 8, rate: 0.4, brain: 'leap', cost: 3, r: 0.7, goo: 0x5ae0c0 }),
  E({ id: 'wasp', name: 'Wespe', hp: 42, speed: 6.4, dmg: 14, range: 9, rate: 0.5, brain: 'fly', fly: 2.6, cost: 2, goo: 0xf2c230, max: 12 }),
  E({ id: 'dungbeetle', name: 'Mistkäfer', hp: 280, speed: 2.6, dmg: 34, range: 15, rate: 0.24, armor: 1, brain: 'roll', cost: 6, r: 0.95, h: 1.3, scale: 1.15, mass: 3, max: 6 }),
  E({ id: 'stagbeetle', name: 'Hirschkäfer', hp: 850, speed: 3.0, dmg: 45, range: 13, rate: 0.28, armor: 2, back: true, brain: 'charge', cost: 12, r: 1.5, h: 1.9, mass: 8, max: 4, goo: 0xd8a03a }),
  E({ id: 'mole', name: 'Der Maulwurf', hp: 5200, speed: 3.4, dmg: 45, range: 4.6, rate: 0.5, armor: 1, brain: 'mole', cost: 60, r: 2.5, h: 3.4, mass: 60, boss: true, max: 1, goo: 0xc2352a }),
  E({ id: 'mouse', name: 'Maus (Computer)', hp: 30, speed: 6.0, dmg: 8, scale: 0.95, goo: 0x2a2d30, walk: 5 }),
  E({ id: 'stapler', name: 'Heftklammerer', hp: 75, speed: 3.0, dmg: 9, range: 13, rate: 0.55, brain: 'shoot', cost: 3, goo: 0x2a2d30, h: 1.4 }),
  E({ id: 'alarmclock', name: 'Wecker', hp: 55, speed: 5.6, dmg: 46, range: 2.0, brain: 'boom', cost: 3, goo: 0x2a2d30, h: 1.6, max: 10 }),
  E({ id: 'drone', name: 'Spielzeugdrohne', hp: 52, speed: 5.0, dmg: 9, range: 10, rate: 0.6, brain: 'fly', fly: 3.2, cost: 3, goo: 0x2a2d30, max: 10, scale: 1.05 }),
  E({ id: 'razor', name: 'Rasierer', hp: 720, speed: 3.4, dmg: 40, range: 12, rate: 0.3, armor: 2, back: true, brain: 'charge', cost: 10, r: 1.3, h: 1.6, mass: 8, goo: 0x2a2d30, max: 4 }),
  E({ id: 'toaster', name: 'Toaster', hp: 1250, speed: 1.6, dmg: 34, range: 20, rate: 0.24, armor: 2, back: true, brain: 'mortar', cost: 16, r: 1.6, h: 2.9, mass: 14, goo: 0x2a2d30, max: 2 }),
  E({ id: 'vacuum', name: 'SAUGMEISTER 3000', hp: 6200, speed: 3.6, dmg: 40, range: 4, rate: 0.4, armor: 1, brain: 'vacuum', cost: 60, r: 3.1, h: 1.6, mass: 60, boss: true, goo: 0x2a2d30, max: 1 }),
  E({ id: 'gnome', name: 'Gartenzwerg', hp: 72, speed: 5.5, dmg: 14, range: 1.7, brain: 'stare', cost: 2, goo: 0xd42a24, h: 2 }),
  E({ id: 'goldgnome', name: 'Steuerflüchtling', hp: 420, speed: 5.9, dmg: 0, brain: 'flee', cost: 5, goo: 0xf0c23a, h: 2, max: 1, mass: 2.4, scale: 1.1 }),
  E({ id: 'angler', name: 'Angelzwerg', hp: 100, speed: 3.4, dmg: 10, range: 12, rate: 0.26, brain: 'hook', cost: 4, goo: 0x7b3fa0, h: 2, max: 5 }),
  E({ id: 'lantern', name: 'Laternenzwerg', hp: 95, speed: 3.0, dmg: 26, range: 16, rate: 0.3, brain: 'sniper', cost: 4, goo: 0xe0a020, h: 2, max: 6 }),
  E({ id: 'barrow', name: 'Schubkarrenzwerg', hp: 420, speed: 3.1, dmg: 20, range: 2.4, rate: 0.7, armor: 3, back: true, brain: 'shield', cost: 7, r: 1.1, h: 2, mass: 5, goo: 0x3f9a55, max: 5 }),
  E({ id: 'flamingo', name: 'Plastikflamingo', hp: 640, speed: 4.6, dmg: 32, range: 3.6, rate: 0.7, armor: 1, brain: 'stalk', cost: 10, r: 1.0, h: 4.2, mass: 5, goo: 0xff5f9a, walk: 1.7, max: 4 }),
  E({ id: 'gnomeking', name: 'Der Gartenkönig', hp: 5600, speed: 2.6, dmg: 45, range: 5, rate: 0.4, armor: 1, brain: 'king', cost: 60, r: 2.2, h: 6.5, mass: 60, boss: true, goo: 0xd42a24, walk: 1.0, max: 1 }),
].map(e => [e.id, e]));
export const factions: Record<Faction, { name: string; short: string; swarm: [string, number, number][]; boss: string; nest: string; col: string; motto: string }> = {
  // [enemy, weight, minimum difficulty]
  krabbler: { name: 'Die Krabbler', short: 'Krabbler', boss: 'mole', nest: 'Ameisenhügel', col: '#b8d83a', motto: 'Sechs Beine, null Respekt.', swarm: [['ant', 10, 1], ['fireant', 4, 3], ['stinkbug', 2.4, 1], ['spider', 2.2, 2], ['wasp', 2.2, 2], ['dungbeetle', 1.3, 3], ['stagbeetle', 0.9, 4]] },
  geraete: { name: 'Die Geräte', short: 'Geräte', boss: 'vacuum', nest: 'Steckdosenleiste', col: '#ff4a3a', motto: 'Garantie erloschen. Zorn nicht.', swarm: [['mouse', 9, 1], ['stapler', 5, 1], ['alarmclock', 2.2, 2], ['drone', 2.2, 2], ['razor', 1.2, 4], ['toaster', 0.8, 4]] },
  zwerge: { name: 'Die Zwergenfront', short: 'Zwerge', boss: 'gnomeking', nest: 'Zwergenhöhle', col: '#ff5f9a', motto: 'Sie bewegen sich nur, wenn du wegschaust.', swarm: [['gnome', 9, 1], ['angler', 2.2, 1], ['lantern', 2.4, 2], ['barrow', 1.6, 2], ['flamingo', 1.3, 3]] },
};

// ------------------------------------------------------------------ sectors / missions
export interface Planet { id: string; name: string; biome: string; faction: Faction; rank: number; blurb: string; col: number }
export const planets: Planet[] = [
  { id: 'kleingarten', name: 'Kleingarten VII', biome: 'garten', faction: 'krabbler', rank: 0, col: 0x7fa03e, blurb: 'Eine friedliche Welt voller Blumen, bis wir landeten. Seitdem wehren sich die Einheimischen. Unfassbar.' },
  { id: 'sandkasten', name: 'Buddelwüste Beta', biome: 'sandkasten', faction: 'krabbler', rank: 1, col: 0xf0cf8a, blurb: 'Strategisch wertlos. Wir halten sie aus Prinzip und weil jemand sein Schäufelchen vergessen hat.' },
  { id: 'gefrierfach', name: 'Frostfach IX', biome: 'gefrierfach', faction: 'geraete', rank: 2, col: 0xcfe8f7, blurb: 'Minus 18 Grad. Hier lagert die eiserne Reserve an Fischstäbchen. Die Geräte wollen sie auftauen.' },
  { id: 'bescherung', name: 'Bescherung Prime', biome: 'bescherung', faction: 'zwerge', rank: 3, col: 0xf3f1f4, blurb: 'Heiligabend, ganzjährig. Die Zwerge halten die Geschenke besetzt und fordern Mitbestimmung.' },
  { id: 'keller', name: 'Hobbykeller Omega', biome: 'keller', faction: 'geraete', rank: 5, col: 0x5e6678, blurb: 'Offiziell existiert dieser Keller nicht. Deshalb gibt es dort auch keine Gefahrenzulage.' },
  { id: 'grillplatz', name: 'Grillplatz Inferno', biome: 'grillplatz', faction: 'zwerge', rank: 7, col: 0xff5a14, blurb: 'Der Boden glüht, die Wurst ist durch. Die Zwerge haben die Zange, und wer die Zange hat, hat die Macht.' },
];
export type MissionType = 'nester' | 'formular' | 'batterie' | 'flagge' | 'boss' | 'rakete';
export const missionTypes: Record<MissionType, { name: string; brief: string; rank: number }> = {
  nester: { name: 'Schädlinge abmelden', brief: 'Alle Nester mit Granaten oder Anträgen schließen. Die Bewohner wurden angeschrieben und haben nicht reagiert.', rank: 0 },
  flagge: { name: 'Geschirrtuch hissen', brief: 'An jedem Mast das Tuch der Vereinigten Vororte hissen und daneben stehen bleiben, bis es oben ist.', rank: 0 },
  formular: { name: 'Formular A38 einreichen', brief: 'Terminals suchen, Code eingeben, Upload verteidigen. Der Server ist ein Kollege namens Bernd, also dauert es.', rank: 1 },
  batterie: { name: 'Batterien wechseln', brief: 'Batterien zum Sendemast tragen. Mit Batterie im Arm kannst du nicht schießen. Das ist so gewollt.', rank: 2 },
  rakete: { name: 'Silvester vorziehen', brief: 'Rakete scharf machen, Countdown überstehen, weit weggehen. Anwohner gelten als Publikum.', rank: 3 },
  boss: { name: 'Personalgespräch mit dem Chef', brief: 'Erst ein Nest räumen, dann zum Chef gehen. Kündigungsfrist: ein Magazin.', rank: 4 },
};
/** special conditions some offers come with */
export const twists = [
  { id: 'schwerkraft', name: 'Schwerkraft im Rückstand', brief: 'Wird nachgeliefert. Wer fällt, fällt länger.' },
  { id: 'zahltag', name: 'Zahltag', brief: 'Doppelte Beute. Der Gegner hat davon gehört.' },
  { id: 'amtshilfe', name: 'Amtshilfe', brief: 'Anträge laden doppelt so schnell.' },
  { id: 'haftung', name: 'Haftungsausschluss', brief: 'Explosionen fallen 40 % größer aus. Alle.' },
  { id: 'doppelt', name: 'Doppelte Buchführung', brief: 'Jeder Angriff kommt zweimal.' },
  { id: 'ausflug', name: 'Betriebsausflug', brief: 'Eine zweite Feindfraktion ist mitgekommen.' },
];
/** who tags along on a works outing, already known when the mission is offered */
export const guestOf = (p: Planet, type: string): Faction => { const o = (Object.keys(factions) as Faction[]).filter(k => k !== p.faction); return o[(type.length + p.id.length) % o.length]; };
export const twistBrief = (id: string, p: Planet, type: string) => id === 'ausflug' ? `Die ${factions[guestOf(p, type)].short} sind mitgekommen.` : twists.find(t => t.id === id)!.brief;
/** things worth pinning on. The check sees the result and the save after the mission was booked */
export const medals: { id: string; name: string; desc: string; c: [string, string]; ok: (r: Result, s: Save) => boolean }[] = [
  { id: 'da', name: 'Anwesenheitsnadel', desc: 'Einen Einsatz lebend im Bus beenden.', c: ['#d9342b', '#f5efdc'], ok: r => r.won && !r.stranded },
  { id: 'fuss', name: 'Wandernadel', desc: 'Den Auftrag erfüllen und dem Bus nachwinken.', c: ['#3aa050', '#c89a5a'], ok: r => r.stranded === 'alive' && r.feats.includes('missed') },
  { id: 'posthum', name: 'Ehrengrab, geteilt', desc: 'Auftrag erfüllt, niemand mehr übrig.', c: ['#1d241f', '#b0b6ac'], ok: r => r.stranded === 'dead' },
  { id: 'tuer', name: 'Fuß in der Tür', desc: 'Mit höchstens drei Sekunden Rest einsteigen.', c: ['#f2c230', '#1d241f'], ok: r => r.feats.includes('door') },
  { id: 'weste', name: 'Weiße Weste', desc: 'Ab Schwierigkeit 4 selbst keinen Nachruf brauchen.', c: ['#f5efdc', '#a8d4f0'], ok: r => r.won && !r.stranded && r.diff >= 4 && r.deaths === 0 },
  { id: 'sieben', name: 'Formular 7b in Gold', desc: 'Drei Kollegen in einem Einsatz erledigen. Aus Versehen.', c: ['#f6b3c4', '#a0274a'], ok: r => r.ff >= 3 },
  { id: 'eigen', name: 'Eigentor des Monats', desc: 'Am eigenen Antrag sterben.', c: ['#ff6a1a', '#1b5a43'], ok: r => r.feats.includes('self') },
  { id: 'dose', name: 'Punktlandung', desc: 'Mit der eigenen Dose einen schweren Gegner oder drei kleine treffen.', c: ['#1b5a43', '#d9342b'], ok: r => r.feats.includes('pod') },
  { id: 'sammel', name: 'Sammelbescheid', desc: '15 Gegner mit einem Antrag auf einen Schlag erledigen. Geräte zählen nicht.', c: ['#5a48c8', '#f2c230'], ok: r => r.feats.includes('mass') },
  { id: 'band', name: 'Fließband', desc: '250 Gegner in einem Einsatz.', c: ['#6b7076', '#ff6a1a'], ok: r => r.kills >= 250 },
  { id: 'steuer', name: 'Steuerfahnder', desc: 'Den Steuerflüchtling stellen.', c: ['#e8b84a', '#3a2c10'], ok: r => r.feats.includes('gold') },
  { id: 'eile', name: 'Feierabend um drei', desc: 'Ab Schwierigkeit 4 in unter 90 Sekunden fertig.', c: ['#58b8ff', '#f5efdc'], ok: r => r.won && !r.stranded && r.diff >= 4 && r.time < 90 },
  { id: 'chefs', name: 'Betriebsrat', desc: 'Alle drei Chefs freistellen.', c: ['#d9342b', '#f2c230'], ok: (_r, s) => s.bosses.length >= 3 },
  { id: 'jaeger', name: 'Kammerjäger', desc: '2500 Gegner insgesamt.', c: ['#5c7a12', '#1d241f'], ok: (_r, s) => s.stats.kills >= 2500 },
  { id: 'teil', name: 'Verschleißteil', desc: '50 Nachrufe insgesamt.', c: ['#8a8f86', '#d9342b'], ok: (_r, s) => s.stats.deaths >= 50 },
  { id: 'dosegold', name: 'Goldene Dose', desc: 'Schwierigkeit 7 überleben.', c: ['#f2c230', '#f5efdc'], ok: r => r.won && !r.stranded && r.diff >= 7 },
  { id: 'krieg', name: 'Weltfrieden, befristet', desc: 'Alle Planeten auf 100 % Gemütlichkeit bringen.', c: ['#58b8ff', '#3aa050'], ok: (_r, s) => s.war > 1 },
];
export const difficulties = [
  { n: 1, name: 'Kaffeefahrt', mul: 0.6, reward: 1, rank: 0 }, { n: 2, name: 'Elternabend', mul: 0.85, reward: 1.3, rank: 0 }, { n: 3, name: 'Steuererklärung', mul: 1.1, reward: 1.7, rank: 2 }, { n: 4, name: 'Umzug, vierter Stock', mul: 1.4, reward: 2.2, rank: 4 }, { n: 5, name: 'Familienfeier', mul: 1.6, reward: 2.9, rank: 6 }, { n: 6, name: 'Baumarkt am Samstag', mul: 1.95, reward: 3.7, rank: 9 }, { n: 7, name: 'Montag', mul: 2.4, reward: 5, rank: 12 },
];
export const ranks = ['Praktikant', 'Aushilfe', 'Aushilfe mit Schlüssel', 'Sachbearbeiter', 'Obersachbearbeiter', 'Teamleiter ohne Team', 'Amtsrat', 'Oberamtsrat', 'Schießbeauftragter', 'Brandschutzhelfer', 'Regierungsdirektor', 'Oberregierungsdirektor', 'Unterstaatssekretär', 'Held der Hausordnung', 'Taschengeneral', 'Frührentner (ehrenhalber)'];
export const rankXp = (r: number) => Math.round(120 * r + 45 * r * r);

export const upgrades = [
  { id: 'kurze', name: 'Größeres Gläschen', desc: '+1 Kurzer pro Einsatz', max: 2, price: [50, 160] },
  { id: 'granaten', name: 'Tiefere Hosentaschen', desc: '+1 Granate', max: 3, price: [40, 90, 200] },
  { id: 'magazin', name: 'Klebeband', desc: 'Schneller nachladen (15 % je Stufe)', max: 3, price: [60, 130, 260] },
  { id: 'panzer', name: 'Zweite Kartonschicht', desc: '+20 Lebenspunkte', max: 3, price: [70, 160, 300] },
  { id: 'antrag', name: 'Kurzer Dienstweg', desc: 'Anträge laden 12 % schneller je Stufe', max: 3, price: [90, 190, 360] },
  { id: 'nachruecker', name: 'Stellenplan erweitern', desc: '+1 Nachrücker pro Einsatz', max: 2, price: [120, 340] },
  { id: 'kollege', name: 'Kollegenschulung', desc: 'Deine Kollegen treffen öfter. Vor allem andere.', max: 3, price: [60, 150, 300] },
];
export const capes = [
  { id: 'rot', name: 'Karo Klassik', a: 0xd2352b, b: 0xf6f1e4, price: 0 }, { id: 'blau', name: 'Karo Nordsee', a: 0x2a5ab8, b: 0xf6f1e4, price: 30 }, { id: 'gruen', name: 'Karo Vereinsheim', a: 0x1f7a4a, b: 0xf2e6b8, price: 30 }, { id: 'warnung', name: 'Warnweste', a: 0xff7a12, b: 0xd8f23a, price: 80 }, { id: 'rosa', name: 'Durchschlag, rosa', a: 0xf49ab6, b: 0xfbe3ea, price: 80 }, { id: 'nacht', name: 'Beerdigung (schick)', a: 0x17181c, b: 0x3a3d46, price: 150 }, { id: 'gold', name: 'Tafelsilber, in Gold', a: 0xe0b23a, b: 0xfff0b8, price: 12 },
];
export const suits = [
  { id: 'gruen', name: 'Vereinsgrün', suit: 0x46583c, plate: 0x2f7a4a, cap: 0xd9342b, capMark: 0xf4efe0, visor: 0xffa030, price: 0 }, { id: 'sand', name: 'Sandkasten', suit: 0x8a7350, plate: 0xd9b26a, cap: 0x2a5ab8, capMark: 0xf4efe0, visor: 0x7af0ff, price: 60 }, { id: 'winter', name: 'Tiefkühlware', suit: 0x8fa6b8, plate: 0xeef4f8, cap: 0x3a8ad4, capMark: 0xffffff, visor: 0xff6a5a, price: 90 }, { id: 'weihnacht', name: 'Bescherung', suit: 0x8a1f1f, plate: 0xc9281e, cap: 0xf4efe0, capMark: 0xc9281e, visor: 0xffe070, price: 120 }, { id: 'keller', name: 'Nachtschicht', suit: 0x24262e, plate: 0x3b3f4c, cap: 0x15161a, capMark: 0xb44aff, visor: 0xd06aff, price: 160 }, { id: 'gold', name: 'Goldener Handschlag', suit: 0x5a4a2a, plate: 0xe0b23a, cap: 0xf0c84a, capMark: 0x5a1f1f, visor: 0xffffff, price: 25 },
];
