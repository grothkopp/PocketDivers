import * as THREE from 'three';
import { rnd } from './build';

/**
 * Surfaces are drawn once by the graphics chip when a planet loads and then only looked up.
 * That is what lets a phone show real grass litter, gravel and wood grain at full speed.
 */
const LIB = /* glsl */`
precision highp float; precision highp int;
uint pcg(uint v){ uint s = v*747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s)*277803737u; return (w >> 22u) ^ w; }
float hh(vec2 c, float per, float seed){ ivec2 i = ivec2(mod(c, per)); return float(pcg(uint(i.x) + pcg(uint(i.y) + pcg(uint(seed)))) >> 8u) / 16777215.0; }
float vn(vec2 u, float per, float seed){ vec2 p = u*per, i = floor(p), f = p - i; f = f*f*f*(f*(f*6.0-15.0)+10.0); return mix(mix(hh(i,per,seed),hh(i+vec2(1,0),per,seed),f.x), mix(hh(i+vec2(0,1),per,seed),hh(i+vec2(1,1),per,seed),f.x), f.y); }
/** stretched noise: different periods along x and y */
float vs(vec2 u, vec2 per, float seed){ vec2 p = u*per, i = floor(p), f = p - i; f = f*f*(3.0-2.0*f); vec2 a = mod(i, per), b = mod(i+1.0, per); return mix(mix(hh(a,4096.0,seed),hh(vec2(b.x,a.y),4096.0,seed),f.x), mix(hh(vec2(a.x,b.y),4096.0,seed),hh(b,4096.0,seed),f.x), f.y); }
float fbm(vec2 u, float per, float seed){ return vn(u,per,seed)*0.5 + vn(u,per*2.0,seed+1.0)*0.25 + vn(u,per*4.0,seed+2.0)*0.15 + vn(u,per*8.0,seed+3.0)*0.1; }
/** cells: nearest and second nearest distance, cell id */
vec3 cell(vec2 u, float per, float seed){ vec2 p = u*per, i = floor(p), f = p - i; float a = 9.0, b = 9.0, id = 0.0; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 g = vec2(x,y), c = i+g; vec2 o = vec2(hh(c,per,seed),hh(c,per,seed+7.0)); float d = length(g+o-f); if(d<a){ b=a; a=d; id=hh(c,per,seed+13.0); } else if(d<b) b=d; } return vec3(a,b,id); }
`;
const VS = 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** 0 grass blade, 1 pebble, 2 angular chip, 3 thin needle */
interface Layer { shape: 0 | 1 | 2 | 3; n: number; len: [number, number]; wid: [number, number]; h: [number, number]; cols: number[]; rough: number; lift?: number; clump?: number }
interface Spec { base: string; scatter: Layer[]; norm: number; ao: number }

const GRAIN = 'fbm(u,64.0,40.0)';
/** [open ground, path] per biome style. `u` runs over the tile, c = colour (linear), h = height 0..1, r = roughness */
const SPECS: Record<number, [Spec, Spec]> = {
  0: [
    { base: `float n = fbm(u,6.0,1.0), g = ${GRAIN}; c = mix(vec3(0.055,0.10,0.022), vec3(0.10,0.17,0.035), n)*(0.6+0.7*g); h = n*0.16+g*0.05; r = 0.95;`, norm: 1.25, ao: 1.5, scatter: [
      { shape: 0, n: 2600, len: [0.03, 0.075], wid: [0.0035, 0.006], h: [0.05, 0.34], cols: [0x4f7d24, 0x5f9029, 0x74a336, 0x456f22, 0x86a83e], rough: 0.72, clump: 7 },
      { shape: 0, n: 1500, len: [0.04, 0.09], wid: [0.0035, 0.0065], h: [0.32, 0.72], cols: [0x7fae38, 0x92bb45, 0x6a9a2e, 0xa3b44e, 0x9ab052], rough: 0.62, clump: 5 },
      { shape: 0, n: 90, len: [0.03, 0.07], wid: [0.003, 0.005], h: [0.6, 0.8], cols: [0xb49a58, 0xa08446], rough: 0.8 }] },
    { base: `float n = fbm(u,5.0,3.0), g = fbm(u,40.0,9.0); vec2 q = u+0.02*vec2(vn(u,24.0,21.0),vn(u,24.0,22.0)); vec3 k = cell(q,19.0,5.0), k2 = cell(q,64.0,6.0); float cl = smoothstep(0.6,0.1,k.x)*smoothstep(0.35,0.6,k.z)*0.6+smoothstep(0.55,0.05,k2.x)*0.4; c = mix(vec3(0.115,0.062,0.030), vec3(0.27,0.165,0.085), n*0.5+cl*0.25+g*0.35)*(0.72+0.5*k.z*cl); h = n*0.2+cl*0.26+g*0.16; r = 0.94;`, norm: 1.5, ao: 1.3, scatter: [
      { shape: 1, n: 520, len: [0.002, 0.007], wid: [0.002, 0.006], h: [0.4, 0.56], cols: [0x8a7458, 0x6d5a44, 0xa89472, 0x5a4632], rough: 0.8 },
      { shape: 1, n: 60, len: [0.008, 0.017], wid: [0.007, 0.013], h: [0.4, 0.8], cols: [0x97907f, 0x7c776c, 0xaa9f88], rough: 0.7 },
      { shape: 3, n: 80, len: [0.02, 0.06], wid: [0.0012, 0.002], h: [0.45, 0.6], cols: [0x6a4a2a, 0xa8854e, 0x8fa04a], rough: 0.8 }] },
  ],
  1: [
    { base: `float w = fbm(u,4.0,2.0), g = vn(u,340.0,8.0), g2 = vn(u,170.0,9.0); float x = (u.y*13.0 + u.x*4.0 + (w-0.5)*2.3); float rp = fract(x + (vn(u,9.0,4.0)-0.5)*0.55); rp = rp < 0.72 ? rp/0.72 : (1.0-rp)/0.28; rp = rp*rp*(3.0-2.0*rp); float am = smoothstep(0.25,0.6,vn(u,3.0,17.0)); c = mix(vec3(0.70,0.47,0.25), vec3(0.92,0.71,0.44), 0.25+0.4*rp*am+0.35*w)*(0.80+0.3*g+0.1*g2); if(g2>0.9) c *= 0.72; h = 0.12+rp*0.42*am+g*0.07+w*0.1; r = 0.93;`, norm: 1.25, ao: 0.9, scatter: [
      { shape: 1, n: 240, len: [0.0015, 0.004], wid: [0.0015, 0.0035], h: [0.45, 0.58], cols: [0xc9a878, 0xf4ead8, 0x9a7a58, 0xe8c090], rough: 0.7 },
      { shape: 2, n: 26, len: [0.005, 0.011], wid: [0.004, 0.008], h: [0.45, 0.6], cols: [0xf2e2d2, 0xe6b49a, 0xc89a7a], rough: 0.45 }] },
    { base: `float w = fbm(u,5.0,2.0), g = vn(u,300.0,8.0); vec3 k = cell(u,11.0,5.0); float cr = smoothstep(0.0,0.09,k.y-k.x); float cm = smoothstep(0.5,0.75,vn(u,4.0,31.0))*0.7; cr = mix(1.0,cr,cm); c = mix(vec3(0.42,0.25,0.12), vec3(0.62,0.41,0.22), w)*(0.8+0.32*g)*(0.72+0.28*cr); h = 0.2+w*0.3+cr*0.22+g*0.07; r = 0.9;`, norm: 1.3, ao: 1.2, scatter: [
      { shape: 1, n: 330, len: [0.002, 0.006], wid: [0.002, 0.005], h: [0.6, 0.75], cols: [0x9a7a58, 0xc49a6a, 0x7a6048, 0xd8c0a0], rough: 0.75 }] },
  ],
  2: [
    { base: `float n = fbm(u,4.0,1.0), f = fbm(u,24.0,2.0); vec3 k = cell(u+0.02*vec2(vn(u,9.0,3.0),vn(u,9.0,4.0)),6.0,5.0), k2 = cell(u+0.015*vec2(vn(u,16.0,6.0),vn(u,16.0,7.0)),15.0,9.0); float e = k.y-k.x, e2 = k2.y-k2.x; float ck = (1.0-smoothstep(0.0,0.035,e)) , ck2 = (1.0-smoothstep(0.0,0.03,e2))*smoothstep(0.45,0.7,vn(u,5.0,21.0)); float fr = smoothstep(0.42,0.68,n*0.6+f*0.45); c = mix(vec3(0.10,0.30,0.52), vec3(0.20,0.47,0.68), k.z*0.5+n*0.5); c = mix(c, vec3(0.66,0.82,0.92), max(ck*0.75,ck2*0.5)); c += (1.0-smoothstep(0.0,0.35,e))*0.05; vec3 b = cell(u,64.0,12.0); c = mix(c, vec3(0.7,0.86,0.95), (1.0-smoothstep(0.10,0.16,b.x))*step(0.72,b.z)*0.6); c = mix(c, vec3(0.70,0.82,0.90)*(0.85+0.25*vn(u,220.0,4.0)), fr*0.85); h = 0.3 - ck*0.22 - ck2*0.12 + fr*(0.18+0.2*vn(u,160.0,6.0)) + k.z*0.05; r = mix(0.12, 0.85, fr);`, norm: 1.2, ao: 0.8, scatter: [
      { shape: 2, n: 60, len: [0.003, 0.01], wid: [0.002, 0.006], h: [0.4, 0.6], cols: [0xd8f0ff, 0xb8e0f8, 0xffffff], rough: 0.12 }] },
    { base: `float n = fbm(u,5.0,1.0), f = fbm(u,30.0,2.0), g = vn(u,300.0,4.0); vec3 k = cell(u,26.0,8.0); c = mix(vec3(0.70,0.80,0.89), vec3(0.93,0.97,0.99), n*0.4+f*0.6)*(0.88+0.16*g); h = n*0.35+f*0.35+(1.0-k.x)*0.16+g*0.05; r = 0.8;`, norm: 1.35, ao: 0.9, scatter: [
      { shape: 1, n: 420, len: [0.002, 0.008], wid: [0.002, 0.007], h: [0.5, 0.75], cols: [0xffffff, 0xeaf4fc, 0xdcecf8], rough: 0.7 },
      { shape: 2, n: 40, len: [0.004, 0.012], wid: [0.003, 0.007], h: [0.5, 0.75], cols: [0xc0e4fa, 0xe8f8ff], rough: 0.15 }] },
  ],
  3: [
    { base: `float n = fbm(u,8.0,1.0), g = ${GRAIN}; c = mix(vec3(0.012,0.010,0.009), vec3(0.05,0.042,0.036), n)*(0.6+0.8*g); h = n*0.16; r = 0.95;`, norm: 1.25, ao: 1.6, scatter: [
      { shape: 2, n: 560, len: [0.018, 0.034], wid: [0.013, 0.025], h: [0.12, 0.42], cols: [0x2e2926, 0x26221f, 0x38322e, 0x443d38], rough: 0.62 },
      { shape: 2, n: 270, len: [0.022, 0.046], wid: [0.016, 0.032], h: [0.38, 0.78], cols: [0x3a3430, 0x2b2623, 0x4c443e, 0x5e564f], rough: 0.55 },
      { shape: 1, n: 480, len: [0.002, 0.006], wid: [0.002, 0.005], h: [0.3, 0.7], cols: [0x8d857c, 0x6b635c, 0xa39b92], rough: 0.95 }] },
    { base: `float n = fbm(u,5.0,1.0), f = fbm(u,28.0,2.0), g = vn(u,280.0,4.0); c = mix(vec3(0.13,0.105,0.09), vec3(0.36,0.31,0.27), n*0.45+f*0.55)*(0.8+0.3*g); h = n*0.3+f*0.35+g*0.06; r = 0.97;`, norm: 1.2, ao: 1.1, scatter: [
      { shape: 2, n: 170, len: [0.004, 0.013], wid: [0.003, 0.010], h: [0.45, 0.65], cols: [0x2a2522, 0x3a332e, 0x1d1a18], rough: 0.7 },
      { shape: 1, n: 420, len: [0.0015, 0.005], wid: [0.0015, 0.004], h: [0.45, 0.6], cols: [0xb0a89e, 0x8a8178, 0x4a423c], rough: 0.95 }] },
  ],
  4: [
    { base: `float n = fbm(u,4.0,1.0), f = fbm(u,20.0,2.0), g = vn(u,256.0,4.0); vec3 k = cell(u,40.0,5.0); float pit = 1.0-smoothstep(0.08,0.2,k.x); pit *= step(0.93,k.z)*smoothstep(0.4,0.6,vn(u,5.0,61.0)); vec2 q = u+0.03*vec2(vn(u,8.0,14.0),vn(u,8.0,15.0)); vec3 v = cell(q,3.0,23.0); float ck = (1.0-smoothstep(0.0,0.016,v.y-v.x))*smoothstep(0.52,0.72,vn(u,3.0,33.0)); vec2 e = abs(u-0.5); float j = smoothstep(0.4915,0.4945,max(e.x,e.y)+0.0015*(f-0.5)); float ag = smoothstep(0.55,0.62,vn(u,90.0,18.0)); c = mix(vec3(0.105,0.112,0.135), vec3(0.215,0.225,0.26), n*0.45+f*0.4+g*0.15); c = mix(c, c*vec3(1.35,1.3,1.22), ag*0.3); c *= 1.0-0.55*pit-0.6*ck; float st = smoothstep(0.56,0.7,fbm(u,3.0,50.0)); c *= 1.0-0.38*st; c *= 1.0-0.72*j; h = 0.55+f*0.1+g*0.06+ag*0.03-pit*0.3-ck*0.3-j*0.5; r = mix(0.78,0.28,st);`, norm: 1.0, ao: 0.9, scatter: [
      { shape: 1, n: 160, len: [0.001, 0.003], wid: [0.001, 0.003], h: [0.6, 0.68], cols: [0x767e92, 0x565d70, 0x9aa2b4], rough: 0.8 }] },
    { base: `float n = fbm(u,5.0,1.0), f = fbm(u,26.0,2.0), g = vn(u,256.0,4.0); vec3 k = cell(u,18.0,5.0); c = mix(vec3(0.19,0.19,0.20), vec3(0.38,0.375,0.38), n*0.4+f*0.6)*(0.86+0.2*g); h = n*0.2+f*0.25+0.2+g*0.05; r = 0.92;`, norm: 1.1, ao: 1.0, scatter: [
      { shape: 2, n: 300, len: [0.002, 0.009], wid: [0.002, 0.007], h: [0.5, 0.7], cols: [0x7e8698, 0x5c6374, 0x98a0b0, 0x484e5e], rough: 0.85 },
      { shape: 3, n: 26, len: [0.012, 0.035], wid: [0.0012, 0.0018], h: [0.55, 0.65], cols: [0xc8a45a, 0xb06a3a, 0x9aa1a8], rough: 0.3 }] },
  ],
  5: [
    { base: `float n = fbm(u,5.0,1.0), f = fbm(u,18.0,2.0); vec2 q = u+0.05*vec2(vn(u,11.0,3.0),vn(u,11.0,4.0))+0.02*vec2(vn(u,34.0,6.0),vn(u,34.0,7.0)); float w = max(vs(q,vec2(40.0,130.0),5.0),1.0-cell(q,30.0,6.0).x)*0.7+0.3*vn(u,220.0,8.0); c = mix(vec3(0.72,0.74,0.82), vec3(0.96,0.95,0.94), n*0.35+f*0.35+w*0.35); h = n*0.45+f*0.34+w*0.2; r = 0.92; if(hh(floor(u*700.0),700.0,9.0)>0.9965){ c = vec3(1.0,0.96,0.84); r = 0.05; }`, norm: 1.35, ao: 0.7, scatter: [
      { shape: 3, n: 34, len: [0.012, 0.03], wid: [0.0011, 0.0016], h: [0.75, 0.9], cols: [0x3f8a4c, 0x2f6f3e, 0x7a9a4a], rough: 0.5 }] },
    { base: `float row = floor(u.y*6.0), y = fract(u.y*6.0), sx = u.x*2.0+hh(vec2(row,3.0),64.0,3.0); float id = hh(vec2(mod(floor(sx),2.0),row),64.0,5.0), x = fract(sx); vec2 g = vec2(u.x, u.y+id*0.37); float wv = vs(g,vec2(6.0,30.0),2.0); float gr = vs(g,vec2(10.0,190.0),4.0)*0.6+vs(g,vec2(28.0,420.0),6.0)*0.4; float ring = 0.5+0.5*sin((g.y*60.0+wv*5.0)*6.2832*0.5); float ed = min(min(y,1.0-y)/6.0, min(x,1.0-x)/2.0); float gap = smoothstep(0.0,0.0035,ed); c = mix(vec3(0.22,0.105,0.045), vec3(0.56,0.32,0.15), 0.25+0.35*gr+0.22*ring+0.3*(id-0.5)); float kn = cell(u,5.0,12.0).x; c *= mix(0.55,1.0,smoothstep(0.03,0.14,kn)); c *= 0.25+0.75*gap; h = 0.3+gap*0.35+gr*0.1; r = 0.42+0.25*gr;`, norm: 0.8, ao: 0.9, scatter: [
      { shape: 3, n: 50, len: [0.012, 0.028], wid: [0.0011, 0.0016], h: [0.8, 0.9], cols: [0x3f8a4c, 0x2f6f3e, 0x5a7a3a], rough: 0.5 },
      { shape: 1, n: 60, len: [0.0015, 0.004], wid: [0.0015, 0.004], h: [0.75, 0.85], cols: [0xc88a4a, 0xf0e0c8], rough: 0.8 }] },
  ],
};

export interface Tile { col: THREE.Texture; nrm: THREE.Texture; dispose(): void }
const quadScene = new THREE.Scene(), ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; quadScene.add(quad);

function layerMesh(layers: Layer[], seed: number) {
  const r = rnd(seed), P: number[] = [], S: number[] = [], C: number[] = [], c = new THREE.Color();
  for (const l of layers) {
    const cl = l.clump ? Array.from({ length: l.clump * l.clump }, () => [r(), r(), r() * 6.28]) : null;
    for (let i = 0; i < l.n; i++) {
      let x = r(), y = r(), a = r() * 6.2832; const k = i / l.n, len = l.len[0] + r() * (l.len[1] - l.len[0]), wid = l.wid[0] + r() * (l.wid[1] - l.wid[0]), h = l.h[0] + (l.h[1] - l.h[0]) * k;
      if (cl) { const q = cl[(r() * cl.length) | 0]; const d = r() * 0.13; const b = r() * 6.28; x = (q[0] + Math.cos(b) * d + 1) % 1; y = (q[1] + Math.sin(b) * d + 1) % 1; a = b + (r() - 0.5) * 1.3; if (r() < 0.3) { x = r(); y = r(); } }
      c.setHex(l.cols[(r() * l.cols.length) | 0]).multiplyScalar(0.82 + r() * 0.36);
      const m = Math.max(len, wid) * 1.2;
      for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) { const X = x + ox, Y = y + oy; if (X < -m || X > 1 + m || Y < -m || Y > 1 + m) continue; P.push(X, Y, a, h); S.push(len, wid, l.shape + l.rough * 0.9, r()); C.push(c.r, c.g, c.b); }
    }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(C), 3)); g.instanceCount = P.length / 4;
  return g;
}
const MRT = 'layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;';
const raw = (vertexShader: string, fragmentShader: string, uniforms: any = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NoBlending });
const scatterMat = () => raw(`precision highp float; in vec3 position; in vec4 iP; in vec4 iS; in vec3 iC; out vec2 q; flat out vec4 s; flat out vec4 b; flat out vec3 c;
  void main(){ q = position.xy*1.05; vec2 p = vec2(q.x*iS.x, q.y*iS.y*(int(iS.z)==0 ? 3.0 : 1.0)); float cs = cos(iP.z), sn = sin(iP.z); vec2 w = iP.xy + vec2(p.x*cs-p.y*sn, p.x*sn+p.y*cs); s = iS; b = iP; c = iC; gl_Position = vec4(w*2.0-1.0, 0.0, 1.0); }`,
  `${LIB} in vec2 q; flat in vec4 s; flat in vec4 b; flat in vec3 c; ${MRT}
  void main(){ int id = int(s.z); float ro = fract(s.z)/0.9; vec3 col = c; float h = b.w;
    if(id==0){ float t = q.x*0.5+0.5, y = q.y*3.0 - (s.w-0.5)*3.6*t*t; float w = (1.0-t*t)*(0.55+0.45*min(1.0,t*5.0)); float k = abs(y)/max(w,0.001); if(k>1.0||t<0.0||t>1.0) discard; col *= (0.42+0.8*t)*(1.0-0.22*(1.0-smoothstep(0.0,0.3,k))); h += 0.16*sin(t*2.6)+0.07*(1.0-k*k); }
    else if(id==1){ float an = atan(q.y,q.x); float e = 1.0-0.10*sin(an*2.0+s.w*6.0)-0.06*sin(an*3.0+s.w*17.0); float d = length(q)/e; if(d>1.0) discard; h += 0.24*sqrt(1.0-d*d)*min(1.0,s.x*90.0); col *= 0.75+0.4*vn(q*0.5+0.5,16.0,floor(s.w*90.0)); }
    else if(id==2){ float d = 0.0, pl = 1.0; for(int i=0;i<6;i++){ float a = (float(i)+0.65*hh(vec2(i,3),64.0,floor(s.w*99.0)))*1.0472; float k = dot(q,vec2(cos(a),sin(a)))/(0.68+0.25*hh(vec2(i,5),64.0,floor(s.w*77.0))); d = max(d,k); } if(d>1.0) discard; vec2 tl = vec2(cos(s.w*50.0),sin(s.w*50.0)); h += 0.22*min(1.0,(1.0-d)*3.2)+0.09*dot(q,tl); col *= 0.72+0.5*vn(q*0.5+0.5,12.0,floor(s.w*50.0)); col = mix(col, col*1.9+0.015, (1.0-smoothstep(0.0,0.35,abs(d-0.72)))*0.45); }
    else { if(abs(q.y)>1.0||abs(q.x)>1.0) discard; h += 0.09*(1.0-q.y*q.y); }
    o0 = vec4(col,h); o1 = vec4(ro); }`);

let sMat: THREE.RawShaderMaterial | null = null;
function bakeTile(gl: THREE.WebGLRenderer, sp: Spec, N: number, seed: number): Tile {
  const old = gl.getRenderTarget(), ac = gl.autoClear; gl.autoClear = false;
  const tmp = new THREE.WebGLRenderTarget(N, N, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const base = raw(VS, `${LIB} in vec2 vUv; ${MRT} void main(){ vec2 u = vUv; vec3 c = vec3(0.5); float h = 0.5, r = 0.9; ${sp.base} o0 = vec4(c,h); o1 = vec4(r); }`);
  quad.material = base; gl.setRenderTarget(tmp); gl.render(quadScene, ortho); base.dispose();
  if (sp.scatter.length) { sMat ??= scatterMat(); const g = layerMesh(sp.scatter, seed), m = new THREE.Mesh(g, sMat), s = new THREE.Scene(); m.frustumCulled = false; s.add(m); gl.render(s, ortho); g.dispose(); }
  const o = { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: N > 512 ? 3 : 2 } as const;
  const col = new THREE.WebGLRenderTarget(N, N, o), nrm = new THREE.WebGLRenderTarget(N, N, o), u = { t: { value: tmp.textures[0] }, tr: { value: tmp.textures[1] } };
  // cavities: how much lower a point lies than its surroundings
  const AO = `float cav(vec2 u){ float h0 = texture(t,u).a, s = 0.0; for(int i=0;i<12;i++){ float a = float(i)*2.4, d = (float(i)+1.0)*0.0011; s += clamp(texture(t,u+vec2(cos(a),sin(a))*d).a-h0,-0.05,0.4); } return clamp(1.0 - s/12.0*${(sp.ao * 4).toFixed(2)}, 0.12, 1.15); }`;
  const f1 = raw(VS, `${LIB} in vec2 vUv; uniform sampler2D t, tr; out vec4 o; ${AO} void main(){ vec4 c = texture(t,vUv); o = vec4(sqrt(clamp(c.rgb*mix(1.0,cav(vUv),0.75),0.0,1.0)), clamp(c.a,0.0,1.0)); }`, u);
  const f2 = raw(VS, `${LIB} in vec2 vUv; uniform sampler2D t, tr; out vec4 o; ${AO} void main(){ float e = 1.0/${N}.0; float x = texture(t,vUv+vec2(e,0)).a-texture(t,vUv-vec2(e,0)).a, y = texture(t,vUv+vec2(0,e)).a-texture(t,vUv-vec2(0,e)).a; vec2 g = vec2(x,y)*${(sp.norm * N / 256).toFixed(3)}; g /= sqrt(1.0+dot(g,g)); o = vec4(0.5-0.5*g, min(1.0,cav(vUv)), texture(tr,vUv).r); }`, u);
  quad.material = f1; gl.setRenderTarget(col); gl.render(quadScene, ortho); quad.material = f2; gl.setRenderTarget(nrm); gl.render(quadScene, ortho);
  f1.dispose(); f2.dispose(); tmp.dispose(); gl.setRenderTarget(old); gl.autoClear = ac;
  return { col: col.texture, nrm: nrm.texture, dispose() { col.dispose(); nrm.dispose(); } };
}
/** the last planet stays in memory: the menu picture and the mission usually share it */
let kept: { key: string; t: [Tile, Tile] } | null = null;
export function groundTiles(gl: THREE.WebGLRenderer, style: number, quality: number): [Tile, Tile] {
  const N = quality === 0 ? 512 : 1024, key = `${style}/${N}`;
  if (kept?.key !== key) { kept?.t.forEach(t => t.dispose()); kept = { key, t: [bakeTile(gl, SPECS[style][0], N, 11 + style), bakeTile(gl, SPECS[style][1], N, 31 + style)] }; }
  return kept.t;
}

/** Shadow play of whatever hangs above the battlefield, one repeating picture per style. */
const COOKIE: Record<number, string> = {
  0: `vec3 a = cell(u+0.03*vec2(vn(u,7.0,1.0),vn(u,7.0,2.0)),9.0,3.0), b = cell(u,17.0,5.0); float m = smoothstep(0.42,0.6,fbm(u,3.0,8.0)); k = 1.0 - m*(1.0-smoothstep(0.42,0.6,min(a.x,b.x+0.16)));`,
  1: 'k = 1.0-0.7*smoothstep(0.5,0.68,fbm(u,3.0,4.0));', 2: 'k = 1.0-0.8*smoothstep(0.48,0.66,fbm(u,3.0,6.0));', 3: 'k = 1.0-0.8*smoothstep(0.42,0.66,fbm(u,4.0,7.0));',
  4: `vec2 p = abs(u-0.5)*2.0; float f = smoothstep(0.80,0.72,p.x)*smoothstep(0.62,0.54,p.y); f *= smoothstep(0.02,0.06,abs(p.x-0.0))*smoothstep(0.02,0.06,abs(p.y-0.0)); k = f;`,
  5: 'k = 1.0-0.7*smoothstep(0.45,0.66,fbm(u,4.0,9.0));',
};
let cookieKept: { s: number; rt: THREE.WebGLRenderTarget } | null = null;
export function cookie(gl: THREE.WebGLRenderer, style: number): THREE.Texture {
  if (cookieKept?.s === style) return cookieKept.rt.texture; cookieKept?.rt.dispose();
  const rt = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), old = gl.getRenderTarget();
  const m = raw(VS, `${LIB} in vec2 vUv; out vec4 o; void main(){ vec2 u = vUv; float k = 1.0; ${COOKIE[style]} o = vec4(k); }`);
  quad.material = m; gl.setRenderTarget(rt); gl.render(quadScene, ortho); gl.setRenderTarget(old); m.dispose(); cookieKept = { s: style, rt }; return rt.texture;
}

/** h = relief, a = brightness factor, g = added roughness */
const DETAIL: [string, number][] = [
  ['float n = fbm(u,14.0,1.0); float s = smoothstep(0.86,0.93,vs(u+0.03*vn(u,5.0,3.0),vec2(3.0,150.0),4.0))+smoothstep(0.88,0.95,vs(u+0.02*vn(u,6.0,5.0),vec2(130.0,4.0),6.0)); h = n*0.12-s*0.10; a = 0.96+0.07*n-0.05*s; g = 0.16*smoothstep(0.45,0.7,fbm(u,4.0,9.0))+s*0.3;', 0.9],
  ['float b = vs(u,vec2(4.0,220.0),1.0), n = fbm(u,5.0,2.0); float s = smoothstep(0.88,0.95,vs(u+0.04*vn(u,5.0,3.0),vec2(90.0,3.0),4.0)); h = b*0.10-s*0.14+n*0.05; a = 0.84+0.18*b+0.12*n+s*0.15; g = 0.16*b+0.26*smoothstep(0.5,0.75,n);', 0.8],
  ['float n = fbm(u,5.0,1.0), f = fbm(u,22.0,2.0); vec3 k = cell(u+0.04*vec2(vn(u,8.0,3.0),vn(u,8.0,4.0)),5.0,5.0); float c = 1.0-smoothstep(0.0,0.05,k.y-k.x); float p = 1.0-smoothstep(0.1,0.25,cell(u,34.0,7.0).x); h = n*0.5+f*0.4-c*0.22-p*0.1; a = 0.62+0.5*n+0.38*f-c*0.28-p*0.12; g = 0.2*f;', 1.5],
  ['vec2 q = u+0.035*vec2(0.0,vn(u,5.0,3.0)); float b = vs(q,vec2(5.0,46.0),1.0), f = vs(q,vec2(14.0,170.0),2.0); float c = smoothstep(0.62,0.8,vs(q,vec2(6.0,30.0),5.0)); h = b*0.55+f*0.22-c*0.35; a = 0.60+0.42*b+0.26*f-c*0.28; g = 0.1*f;', 1.3],
  ['vec2 p = u*64.0; float x = sin(p.x*6.2832)*0.5+0.5, y = sin(p.y*6.2832)*0.5+0.5; float o = step(0.5,fract((floor(p.x)+floor(p.y))*0.5)); float w = mix(x,y,o), n = fbm(u,6.0,2.0); h = w*0.18+n*0.4; a = 0.74+0.2*w+0.25*n; g = 0.05;', 1.1],
  ['vec2 q = u+0.02*vec2(vn(u,6.0,2.0),vn(u,6.0,3.0)); float v = vs(q,vec2(5.0,60.0),1.0); vec3 k = cell(q,14.0,4.0); float e = 1.0-smoothstep(0.0,0.1,k.y-k.x); float n = fbm(u,5.0,6.0); h = v*0.2+n*0.18-e*0.1; a = 0.80+0.16*v+0.22*n+e*0.07; g = 0.12*n;', 0.9],
  ['float n = fbm(u,7.0,1.0), f = fbm(u,30.0,2.0); float p = 1.0-smoothstep(0.08,0.2,cell(u,36.0,3.0).x); h = n*0.35+f*0.14-p*0.12; a = 0.84+0.2*n+0.12*f-p*0.1; g = 0.22*n;', 0.9],
  ['float n = fbm(u,5.0,1.0); vec3 k = cell(u+0.05*vec2(vn(u,7.0,3.0),vn(u,7.0,4.0)),5.0,5.0); float c = 1.0-smoothstep(0.0,0.04,k.y-k.x), f = smoothstep(0.5,0.75,fbm(u,9.0,8.0)); h = n*0.3-c*0.16+f*0.1*vn(u,150.0,2.0); a = 0.84+0.2*n+c*0.28+f*0.1; g = 0.5*f+0.2*c;', 1.0],
  ['vec3 k = cell(u,20.0,1.0); float n = fbm(u,6.0,2.0), p = 1.0-smoothstep(0.1,0.3,cell(u,52.0,3.0).x); h = smoothstep(0.0,0.5,k.y-k.x)*0.22+n*0.2-p*0.08; a = 0.70+0.3*n+0.16*k.z-p*0.12; g = 0.16*n;', 1.0],
  ['float n = fbm(u,6.0,1.0), f = vn(u,90.0,2.0), l = vs(u+0.02*vn(u,4.0,7.0),vec2(3.0,18.0),5.0); h = n*0.45+f*0.2+l*0.25; a = 0.70+0.25*n+0.24*f+0.13*l; g = 0.05;', 1.4],
  ['vec2 p = u*vec2(26.0,34.0); p.y += abs(fract(p.x)-0.5)*1.2; float y = fract(p.y), x = abs(fract(p.x)-0.5)*2.0; float w = sin(y*3.1416)*(1.0-0.55*x*x); float f = fbm(u,40.0,3.0); h = w*0.6+f*0.18; a = 0.56+0.38*w+0.2*f; g = 0.0;', 1.5],
  ['float n = fbm(u,5.0,1.0), f = vs(u+0.03*vec2(vn(u,9.0,2.0),vn(u,9.0,3.0)),vec2(18.0,130.0),4.0); h = f*0.10+n*0.12; a = 0.84+0.14*n+0.12*f; g = 0.08*f;', 0.9],
  ['float n = fbm(u,4.0,1.0); h = 0.5; a = 0.96+0.08*n; g = 0.10*smoothstep(0.5,0.8,n);', 0.1],
  ['vec2 q = u+0.035*vec2(vn(u,9.0,3.0),vn(u,9.0,4.0)); float a1 = vs(q,vec2(110.0,14.0),1.0), a2 = vs(q+0.3,vec2(160.0,22.0),2.0), n = fbm(u,8.0,5.0); h = a1*0.4+a2*0.25+n*0.35; a = 0.52+0.42*a1+0.25*a2+0.25*n; g = 0.0;', 1.3],
];
let det: THREE.WebGLArrayRenderTarget | null = null;
export function detailTexture(gl: THREE.WebGLRenderer): THREE.Texture {
  if (det) return det.texture; const N = 512, old = gl.getRenderTarget();
  // the options of the constructor do not reach the texture of an array target
  det = new THREE.WebGLArrayRenderTarget(N, N, DETAIL.length, { depthBuffer: false }); Object.assign(det.texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 2 });
  DETAIL.forEach(([f, k], i) => {
    const m = raw(VS, `${LIB} in vec2 vUv; out vec4 o; vec3 S(vec2 u){ float h = 0.5, a = 1.0, g = 0.0; ${f} return vec3(h,a,g); } void main(){ float e = 1.0/${N}.0; vec3 s = S(vUv); vec2 d = vec2(S(vUv+vec2(e,0)).x-S(vUv-vec2(e,0)).x, S(vUv+vec2(0,e)).x-S(vUv-vec2(0,e)).x)*${(k * 4).toFixed(2)}; d /= sqrt(1.0+dot(d,d)); o = vec4(0.5-0.5*d, s.y*0.5, s.z); }`);
    quad.material = m; gl.setRenderTarget(det, i); gl.render(quadScene, ortho); m.dispose();
  });
  gl.setRenderTarget(old); return det.texture;
}

/** Smoke, fire, soot and splashes: 4x4 pictures. r = coverage, g = height (heat for fire), ba = slope for lighting. */
const PUFF = 'float n = fbm(u*0.5+0.13*SD,8.0,30.0+SD), m = fbm(u*0.5+0.37,20.0,60.0+SD); float e = (1.0-l) + (n-0.5)*1.05 + (m-0.5)*0.35; a = smoothstep(0.10,0.55,e)*smoothstep(1.0,0.82,l); h = clamp(e*0.75+(m-0.5)*0.5,0.0,1.0);';
const SPRITES = [
  'a = pow(max(0.0,1.0-l),2.2); h = a;',
  PUFF.replace(/SD/g, '1.0'),
  'float y = abs(p.y)*9.0; a = pow(max(0.0,1.0-length(vec2(p.x,y))),1.3); h = a;',
  'float an = atan(p.y,p.x); float k = 0.30+0.62*pow(vs(vec2(an/6.2832+0.5,0.5),vec2(11.0,1.0),3.0),1.6); a = smoothstep(k,k*0.25,l)+pow(max(0.0,1.0-l),3.0)*0.7; h = smoothstep(k,0.0,l);',
  'float n = fbm(u*0.5,12.0,4.0); float d = abs(l-0.80+(n-0.5)*0.05); a = smoothstep(0.16,0.0,d)*(0.55+0.7*n); h = a;',
  'float an = atan(p.y,p.x); float k = 0.26+0.62*vs(vec2(an/6.2832+0.5,0.3),vec2(7.0,1.0),5.0)*(0.55+0.45*vs(vec2(an/6.2832+0.5,0.6),vec2(17.0,1.0),9.0)); float d0 = l/k; vec3 c = cell(u,7.0,8.0); float drop = (c.z > 0.55 && l < 0.88 && l > 0.42) ? 1.0-c.x/(0.10+0.24*(c.z-0.55)*2.0) : 0.0; float q = max(1.0-d0, drop*0.6); a = smoothstep(0.0,0.09,q); h = sqrt(clamp(q*1.4,0.0,1.0))*0.8+0.12*fbm(u,9.0,2.0);',
  'float w = 0.42*(1.0-p.x*p.x); a = smoothstep(w,w-0.06,abs(p.y))*step(abs(p.x),0.96); h = 0.5+0.3*smoothstep(0.05,0.0,abs(p.y))-0.4*abs(p.y);',
  'vec2 q = p+vec2((fbm(u*0.5+0.2,8.0,7.0)-0.5)*0.55*(p.y+1.0),0.0); float w = 0.50*sqrt(clamp((q.y+0.92)*1.6,0.0,1.0))*(1.0-smoothstep(-0.5,0.98,q.y)*0.96); float n = fbm(vec2(u.x*0.6,u.y*0.35),12.0,9.0); a = smoothstep(w,w*0.35,abs(q.x))*smoothstep(1.0,0.5,q.y+n*0.4); h = a*(0.35+n*0.9);',
  PUFF.replace(/SD/g, '5.0'),
  'float an = atan(p.y,p.x)/6.2832+0.5; float ray = vs(vec2(an,0.5),vec2(26.0,1.0),4.0)*0.6+vs(vec2(an,0.5),vec2(61.0,1.0),6.0)*0.4; float n = fbm(u,8.0,11.0), g = fbm(u,30.0,14.0); float r0 = l+(n-0.5)*0.14; float so = smoothstep(0.98,0.30,r0/(0.55+0.62*ray)); a = clamp(so*(0.55+0.6*n)+smoothstep(0.42,0.30,r0)*0.6,0.0,1.0)*smoothstep(1.0,0.86,l); h = 0.5+0.40*exp(-pow((r0-0.42)*8.0,2.0))-0.42*smoothstep(0.42,0.05,r0)+(g-0.5)*0.22*smoothstep(0.7,0.4,r0);',
  PUFF.replace(/SD/g, '9.0') + ' float v = 1.0-abs(m*2.0-1.0); h = clamp(pow(clamp(e*0.8,0.0,1.0),1.4)*(0.25+1.25*v*v),0.0,1.0);',
];
let spr: THREE.WebGLRenderTarget | null = null;
export function spriteAtlas(gl: THREE.WebGLRenderer): THREE.Texture {
  if (spr) return spr.texture; const N = 1024, old = gl.getRenderTarget(); spr = new THREE.WebGLRenderTarget(N, N, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const m = raw(VS, `${LIB} in vec2 vUv; out vec4 o; vec2 S(int k, vec2 p){ float a = 0.0, h = 0.0, l = length(p); vec2 u = p*0.5+0.5; ${SPRITES.map((s, i) => `if(k==${i}){ ${s} }`).join('\n')} return vec2(clamp(a,0.0,1.0),h); }
    void main(){ vec2 g = vUv*4.0, c = floor(g); int k = int(c.x + (3.0-c.y)*4.0); vec2 p = (fract(g)*2.0-1.0)*1.04; vec2 s = S(k,p); float e = 0.02; vec2 d = vec2(S(k,p+vec2(e,0)).y-S(k,p-vec2(e,0)).y, S(k,p+vec2(0,e)).y-S(k,p-vec2(0,e)).y)*7.0; d /= sqrt(1.0+dot(d,d)); float r = max(abs(p.x),abs(p.y)); o = vec4(r > 1.0 ? 0.0 : s.x, clamp(s.y,0.0,1.0), 0.5-0.5*d); }`);
  quad.material = m; gl.setRenderTarget(spr); gl.render(quadScene, ortho); gl.setRenderTarget(old); m.dispose(); return spr.texture;
}
