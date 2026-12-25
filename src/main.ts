import './ui/style.css';
import * as THREE from 'three';
import { Renderer } from './engine/render';
import { Fx } from './engine/fx';
import { audio } from './engine/audio';
import { shared } from './gfx/material';
import { Trooper } from './gfx/trooper';
import { World } from './game/world';
import { biomes } from './game/biomes';
import { Game } from './game/game';
import { capes, suits, weapons, planets, type Planet } from './game/data';
import { Hud } from './ui/hud';
import { Menu } from './ui/menu';
import { save, persist } from './save';
import type { MissionCfg } from './game/types';

const canvas = document.getElementById('c') as HTMLCanvasElement, ui = document.getElementById('ui')!, boot = document.getElementById('boot');
const Q = new URLSearchParams(location.search);
let R: Renderer;
try { R = new Renderer(canvas); } catch (e) { boot!.innerHTML = '<p>Dieses Gerät kann kein WebGL 2. Der Antrag auf Grafik wurde abgelehnt.</p>'; throw e; }
let autoQ = matchMedia('(pointer:coarse)').matches ? 1 : 2;
const quality = () => (save.set.quality < 0 ? autoQ : save.set.quality);
const applyQ = () => { R.setQuality(quality()); fx.density = [0.45, 0.8, 1][quality()]; };
const fx = new Fx(R.gl, R.scene, R.points); applyQ();
const hud = new Hud(ui); let introT = 0, begun = true; let game: Game | null = null, paused = false, last = 0;

// ---- diorama behind the menus
let dio: { w: World; t: Trooper; p: string; time: number; turn: number } | null = null;
function preview(p: Planet) {
  if (dio?.p === p.id) return; dio?.w.dispose(); dio?.t.remove();
  const w = new World(R, biomes[p.biome], 21, [{ x: 0, z: 0, r: 3.4, tag: 'spawn' }], [[[0, 0], [30, -22]]]); fx.reset(w); R.fx.flash = 0; dio = { w, t: mkTrooper(), p: p.id, time: 0, turn: 0.35 };
}
function mkTrooper() { const L = save.loadout; const t = new Trooper(suits.find(s => s.id === L.suit) ?? suits[0], capes.find(c => c.id === L.cape) ?? capes[0]).addTo(R.scene); t.setGun(weapons[save.gun?.id ?? 'dienst'].model); return t; }
function dropDio() { dio?.w.dispose(); dio?.t.remove(); dio = null; }
function drawDio(dt: number) {
  const d = dio!; d.time += dt; const y = d.w.y(0, 0); fx.beginFrame(); d.w.update(dt, 0, 0); const fr = menu.free(); d.turn += ((menu.tab === 'kleider' && fr !== null ? 2.75 : 0.35) - d.turn) * Math.min(1, dt * 4); d.t.pose(dt, 0, y, 0, d.turn + Math.sin(d.time * 0.3) * 0.12, 0, 0, 0, 0); d.w.push(0, 0, 0, 0.9);
  if (Math.random() < dt * 6) { const x = (Math.random() - 0.5) * 16, z = (Math.random() - 0.5) * 12; fx.p(x, d.w.y(x, z) + 1 + Math.random() * 3, z, { v: [0.4, 0.1, 0.1], life: 5, s0: 0.1, c: d.w.b.weatherCol, add: true, glow: 1.4, a: 0.7 }); }
  const a = 0.25 + Math.sin(d.time * 0.11) * 0.12, D = 7.4, c = R.cam, off = fr === null ? menu.side * (R.w / R.h > 1.4 ? 1 : 0) : -(fr * 2 - 1) * D * 1.02 * Math.tan(c.fov * Math.PI / 360) * c.aspect; c.position.set(Math.sin(a) * D + off * 0.4, y + 3.1, Math.cos(a) * D); c.lookAt(off, y + 1.15, 0); c.updateMatrixWorld(); fx.update(dt, c);
  const sc = R.sun.shadow.camera; if (sc.right !== 14) { sc.left = -14; sc.right = 14; sc.top = 14; sc.bottom = -14; sc.updateProjectionMatrix(); } R.fx.focus = 0.45; R.fx.tilt = 0.9; R.fx.hurt = 0; R.fx.desat = 0;
}

const menu = new Menu(ui, {
  preview, restyle: () => { if (dio) { dio.t.remove(); dio.t = mkTrooper(); } }, settings: () => applyQ(),
  reset: () => { quit(); audio.volumes(); applyQ(); if (dio) { dio.t.remove(); dio.t = mkTrooper(); } menu.title(); },
  launch: cfg => { audio.hush(); menu.loading(cfg); audio.music('drop'); wake(); setTimeout(() => launch(cfg), 60); },
});
function launch(cfg: MissionCfg) {
  raise(); audio.preload(); dropDio(); game?.dispose(); game = new Game(R, fx, cfg, hud); hud.attach(game); hud.onPause = pause; R.fx.fade = 1; paused = false; (window as any).game = game;
  hud.onEnd = r => { setTimeout(() => { audio.pause(false); hud.detach(); game?.dispose(); game = null; preview(planets.find(p => p.id === save.planet) ?? planets[0]); menu.result(r, cfg); }, r.won ? 300 : 1200); };
  game.update(0.016); R.render(); begun = false; introT = window.setTimeout(begin, 900); last = performance.now();
}
/** the loading screen goes away, unless the player paused or left in the meantime */
function begin() { clearTimeout(introT); if (begun || !game || paused) return; begun = true; menu.clear(); audio.music('mission', game.cfg.planet.biome); }
function quit() { clearTimeout(introT); audio.hush(); begun = true; audio.pause(false); hud.detach(); game?.dispose(); game = null; paused = false; preview(menu.planet()); }
function pause() { if (!game || paused || game.phase === 'over' || game.phase === 'leave') return; paused = true; hud.release(); audio.pause(true); menu.pause(() => { paused = false; last = performance.now(); audio.pause(false); begin(); }, () => { quit(); menu.hq(); }, game.mission.exitOpen && !game.cfg.training && game.mission.busSt < 4 ? () => { paused = false; last = performance.now(); audio.pause(false); game?.finish(true); } : undefined); }
const upright = () => { if (game && matchMedia('(orientation:portrait) and (max-width:700px)').matches) pause(); };
let lock: any = null; async function wake() { try { lock ??= await (navigator as any).wakeLock?.request('screen'); lock?.addEventListener('release', () => (lock = null)); } catch { /* optional */ } try { if (!document.fullscreenElement && matchMedia('(pointer:coarse)').matches && document.documentElement.requestFullscreen) { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await (screen.orientation as any).lock?.('landscape'); } } catch { /* iOS and embedded views refuse, the game works without */ } }

// ---- adaptive quality: drop a level when the frame time stays high
let slowT = 0, okT = 0, sum = 0, n = 0, before = 0, topQ = 2, capped = false;
/** a phone in low power mode draws 30 frames whatever the quality: when a lower level does not help, take the better picture back */
function adapt(dt: number) {
  if (save.set.quality >= 0 || dt > 0.25) return; okT += dt; sum += dt; n++; if (dt > 1 / 38) slowT += dt; else slowT = Math.max(0, slowT - dt * 0.7);
  if (before && okT > 4) { const now = sum / n; if (now > before * 0.88 && now < 1 / 24) { capped = true; autoQ++; topQ = 2; applyQ(); } before = 0; slowT = okT = sum = n = 0; return; }
  if (!capped && slowT > 3.5 && okT > 5 && autoQ > 0) { before = sum / n; topQ = --autoQ; slowT = okT = sum = n = 0; applyQ(); }
}
/** a smooth mission earns the next one a sharper picture */
function raise() { if (save.set.quality < 0 && !capped && !before && autoQ < topQ && okT > 40 && slowT < 0.3 && sum / n < 1 / 52) { autoQ++; applyQ(); } slowT = okT = sum = n = before = 0; }
const _eye = new THREE.Vector3();
function step(dt: number) {
  shared.uTime.value += dt;
  if (game) { if (!paused) { hud.readInput(); game.update(dt); if (!game) return; const g: Game = game; hud.update(dt); R.fx.hurt = Math.max(g.hit, g.player.hp < g.player.maxHp * 0.3 && g.player.mode !== 'dead' ? 0.35 + 0.15 * Math.sin(g.time * 6) : 0); R.fx.flash = Math.max(0, R.fx.flash - dt * 2); R.fx.tilt = g.phase === 'leave' ? 1 : 0.75; R.fx.focus = 0.48; R.fx.desat += ((g.player.mode === 'dead' ? 0.75 : 0) - R.fx.desat) * Math.min(1, dt * 5); R.fx.fade = Math.max(0, R.fx.fade - dt * 1.4); audio.intensity(g.bossE ? 1 : g.combat, g); _eye.set(g.player.x, g.world.y(g.player.x, g.player.z) + 1.1, g.player.z).applyMatrix4(R.cam.matrixWorldInverse); shared.uEye.value.set(_eye.x, _eye.y, _eye.z, g.phase === 'play' ? 1 : 0); } }
  else if (dio) { R.fx.fade = Math.max(0, R.fx.fade - dt * 2); R.fx.flash = 0; shared.uEye.value.w = 0; drawDio(dt); }
}
function frame(t: number) { requestAnimationFrame(frame); if ((window as any).__manual) return; const dt = Math.min(0.1, (t - last) / 1000 || 0.016); last = t; if (R.resize() && game) hud.layout(); step(dt); if (!paused) { R.render(); adapt(dt); } }
addEventListener('resize', () => { R.resize(); upright(); if (game) setTimeout(() => hud.layout(), 60); }); addEventListener('orientationchange', () => setTimeout(() => { R.resize(true); if (game) hud.layout(); }, 250));
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (game) pause(); audio.pause(true); persist(); } else if (!paused) audio.pause(false); }); document.addEventListener('gesturestart', e => e.preventDefault()); document.addEventListener('dblclick', e => e.preventDefault()); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(ev, () => audio.unlock(), { capture: true });

preview(menu.planet()); menu.title(); boot?.remove(); requestAnimationFrame(frame); setTimeout(() => audio.preload(), 400);
if (Q.has('debug')) { (window as any).dbg = { R, fx, hud, menu, audio, launch, step, render: () => R.render(), save, planets, THREE, get game() { return game; } }; }
else if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js').catch(() => {});
