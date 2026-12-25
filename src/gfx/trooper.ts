import * as THREE from 'three';
import { soldierParts, soldierHip, soldierShoulder, guns, type Skin } from './models';
import { castBig, withLod } from './build';
import { toyMaterial } from './material';

const gunCache = new Map<string, THREE.BufferGeometry>();
export const gunGeo = (id: string) => { let g = gunCache.get(id); if (!g) gunCache.set(id, g = withLod(guns[id] ?? guns.rifle)); return g; };

function towel(a: number, b: number) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 96; const g = c.getContext('2d')!; const A = '#' + a.toString(16).padStart(6, '0'), B = '#' + b.toString(16).padStart(6, '0');
  g.fillStyle = B; g.fillRect(0, 0, 64, 96); g.fillStyle = A; g.globalAlpha = 0.55; for (let i = 0; i < 64; i += 16) g.fillRect(i, 0, 8, 96); for (let j = 0; j < 96; j += 16) g.fillRect(0, j, 64, 8); g.globalAlpha = 1; g.fillRect(0, 84, 64, 4); g.fillStyle = B; for (let i = 0; i < 64; i += 4) g.fillRect(i, 93, 2, 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** Articulated soldier with a tea towel for a cape. */
export class Trooper {
  root = new THREE.Group(); spin = new THREE.Group(); upper = new THREE.Group(); private legs: THREE.Mesh[]; private arms: THREE.Mesh[]; private head: THREE.Mesh; gun: THREE.Mesh; private battery: THREE.Mesh | null = null;
  state = { value: new THREE.Vector4() }; private phase = 0; private cape: THREE.Mesh; private chain: THREE.Vector3[] = []; private vel: THREE.Vector3[] = []; private gunId = ''; recoil = 0; private mats: THREE.Material[] = []; private geos: THREE.BufferGeometry[] = []; private bob = 0;
  constructor(skin: Skin, cape: { a: number; b: number }) {
    const p = soldierParts(skin), { mat, depth } = toyMaterial(false, this.state); this.mats.push(mat, depth); this.geos.push(p.body, p.head, p.legL, p.legR, p.armL, p.armR);
    const mk = (g: THREE.BufferGeometry, x: number, y: number, z: number, to: THREE.Object3D) => { const m = new THREE.Mesh(g, mat); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; castBig(m); m.position.set(x, y, z); to.add(m); return m; };
    this.root.add(this.spin); this.spin.add(this.upper); mk(p.body, 0, 0, 0, this.upper); this.head = mk(p.head, 0, 1.38, 0, this.upper);
    this.legs = [mk(p.legL, -0.15, soldierHip, 0, this.spin), mk(p.legR, 0.15, soldierHip, 0, this.spin)]; this.arms = [mk(p.armL, -0.36, soldierShoulder, 0, this.upper), mk(p.armR, 0.36, soldierShoulder, 0, this.upper)];
    this.gun = mk(gunGeo('rifle'), 0.12, 0.98, 0.42, this.upper);
    const cg = new THREE.PlaneGeometry(1, 1, 3, 6); const cm = new THREE.MeshStandardMaterial({ map: towel(cape.a, cape.b), side: THREE.DoubleSide, roughness: 0.95 }); this.mats.push(cm); this.cape = new THREE.Mesh(cg, cm); this.cape.castShadow = true; this.cape.frustumCulled = false;
    for (let i = 0; i < 7; i++) { this.chain.push(new THREE.Vector3(0, 1.3 - i * 0.16, -0.4)); this.vel.push(new THREE.Vector3()); }
  }
  addTo(s: THREE.Object3D) { s.add(this.root, this.cape); return this; }
  remove() { this.root.removeFromParent(); this.cape.removeFromParent(); this.mats.forEach(m => m.dispose()); this.geos.forEach(g => g.dispose()); this.cape.geometry.dispose(); ((this.cape.material as any).map as THREE.Texture).dispose(); }
  setGun(id: string) { if (id === this.gunId) return; this.gunId = id; this.gun.geometry = gunGeo(id); }
  setBattery(g: THREE.BufferGeometry | null) { if (g && !this.battery) { this.battery = new THREE.Mesh(g, this.gun.material); this.battery.position.set(0, 0.95, 0.62); this.battery.rotation.z = Math.PI / 2; this.battery.castShadow = true; this.upper.add(this.battery); this.gun.visible = false; } else if (!g && this.battery) { this.battery.removeFromParent(); this.battery = null; this.gun.visible = true; } }
  set visible(v: boolean) { this.root.visible = v; this.cape.visible = v; }
  /** mode: 0 normal, 1 dive, 2 tumble, 3 drink, 4 throw */
  pose(dt: number, x: number, y: number, z: number, face: number, moveA: number, speed: number, mode: number, t: number) {
    const r = this.root; r.position.set(x, y, z); r.rotation.y = face; const sp = Math.min(1, speed / 5);
    this.phase += dt * speed * 2.1; const s = Math.sin(this.phase); let d = moveA - face; d = Math.atan2(Math.sin(d), Math.cos(d)); const fwd = Math.cos(d), side = Math.sin(d);
    const lg = this.legs; for (let i = 0; i < 2; i++) { const k = i ? 1 : -1; lg[i].rotation.x = s * k * 0.85 * sp * (fwd >= 0 ? 1 : -1) * Math.max(0.4, Math.abs(fwd)); lg[i].rotation.z = s * k * 0.4 * sp * side; lg[i].position.y = soldierHip + Math.max(0, Math.cos(this.phase) * k) * 0.09 * sp; }
    this.bob += dt * 2.2; this.upper.position.y = Math.abs(Math.cos(this.phase)) * 0.07 * sp + Math.sin(this.bob) * 0.012; this.upper.rotation.set(0.12 * sp * fwd, 0, -0.1 * side * sp + s * 0.04 * sp);
    this.recoil = Math.max(0, this.recoil - dt * 9); this.gun.position.z = 0.42 - this.recoil * 0.16; this.gun.rotation.x = -this.recoil * 0.12; this.arms[0].rotation.set(-0.12 - this.recoil * 0.08, 0.65, 0); this.arms[1].rotation.set(0, -0.32, 0); this.head.rotation.set(Math.sin(this.bob * 0.7) * 0.03 - 0.12 * sp * fwd, Math.sin(this.bob * 0.4) * 0.08 * (1 - sp), 0);
    this.spin.rotation.set(0, 0, 0); this.spin.position.set(0, 0, 0);
    if (mode === 1) { const k = Math.min(1, t * 6) * (t > 0.62 ? Math.max(0, 1 - (t - 0.62) * 5) : 1); this.spin.rotation.x = 1.45 * k; this.spin.position.y = 0.3 * k; this.spin.rotation.y = 0; this.arms[0].rotation.set(-1.4 * k, 0.3, 0); lg[0].rotation.x = 0.3; lg[1].rotation.x = -0.15; }
    else if (mode === 2) { this.spin.rotation.set(t * 11, t * 5, t * 3); this.spin.position.y = 0.7; for (let i = 0; i < 2; i++) { lg[i].rotation.x = Math.sin(t * 23 + i * 2) * 1.2; this.arms[i].rotation.set(Math.sin(t * 19 + i * 3) * 2, 0, (i ? 1 : -1) * 1.1); } }
    else if (mode === 3) { this.arms[0].rotation.set(-1.7, 0.7, 0.2); this.head.rotation.x = -0.6; this.upper.rotation.x = -0.18; }
    else if (mode === 4) { this.arms[0].rotation.set(-2.6 + t * 2.4, 0.2, -0.3); }
    if (this.battery) { this.arms[0].rotation.set(-0.5, 0.35, 0); this.arms[1].rotation.set(-0.5, -0.35, 0); }
    this.cloth(dt);
  }
  private _a = new THREE.Vector3(); private _s = new THREE.Vector3(); private _d = new THREE.Vector3();
  private cloth(dt: number) {
    this.root.updateMatrixWorld(true); const a = this._a.set(0, 1.34, -0.24).applyMatrix4(this.upper.matrixWorld), sd = this._s.set(1, 0, 0).transformDirection(this.upper.matrixWorld), bk = this._d.set(0, 0, -1).transformDirection(this.upper.matrixWorld); const ch = this.chain, L = 0.17;
    if (ch[0].distanceTo(a) > 3) for (let i = 0; i < 7; i++) { ch[i].copy(a); ch[i].y -= i * L; this.vel[i].set(0, 0, 0); }
    const f = Math.exp(-4.5 * dt), w = performance.now() * 0.003; ch[0].copy(a);
    for (let i = 1; i < 7; i++) { const c = ch[i], v = this.vel[i], ox = c.x, oy = c.y, oz = c.z; v.multiplyScalar(f); v.y -= 16 * dt; v.x += Math.sin(w + i * 0.7) * 1.8 * dt + bk.x * 6 * dt; v.z += Math.cos(w * 1.3 + i) * 1.8 * dt + bk.z * 6 * dt; c.addScaledVector(v, dt); const p = ch[i - 1]; let dx = c.x - p.x, dy = c.y - p.y, dz = c.z - p.z; const l = Math.hypot(dx, dy, dz) || 1; c.set(p.x + dx / l * L, p.y + dy / l * L, p.z + dz / l * L); const behind = (c.x - a.x) * bk.x + (c.z - a.z) * bk.z, min = 0.16 + i * 0.012; if (behind < min) { c.x += bk.x * (min - behind); c.z += bk.z * (min - behind); } if (c.y < this.root.position.y + 0.06) c.y = this.root.position.y + 0.06; if (dt > 0) v.set((c.x - ox) / dt, (c.y - oy) / dt, (c.z - oz) / dt).clampLength(0, 9); }
    const p = this.cape.geometry.getAttribute('position') as THREE.BufferAttribute; for (let j = 0; j < 7; j++) for (let i = 0; i < 4; i++) { const u = i / 3 - 0.5, wd = 0.62 + j * 0.05, c = ch[j]; const cv = (0.25 - u * u) * 0.35 * (1 - j * 0.05); p.setXYZ(j * 4 + i, c.x + sd.x * u * wd + bk.x * cv, c.y + sd.y * u * wd, c.z + sd.z * u * wd + bk.z * cv); }
    p.needsUpdate = true; this.cape.geometry.computeVertexNormals();
  }
}
