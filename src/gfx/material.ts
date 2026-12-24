import * as THREE from 'three';

/** Uniforms shared by every toy material in the game. */
export const shared = {
  uTime: { value: 0 },
  uRim: { value: new THREE.Color(0xffffff) },
  uRimK: { value: 0.35 },
  /** view-space position of the player (w = 1 during play): scenery in front of it is dithered away */
  uEye: { value: new THREE.Vector4() },
};

const VERT_HEAD = /* glsl */`
attribute vec4 aFx; attribute vec3 aPivot;
#ifdef USE_STATE
attribute vec4 iState;
#else
uniform vec4 uState;
#endif
uniform float uTime;
varying vec4 vFx; varying vec4 vState;
mat2 rot2(float a){ float s=sin(a), c=cos(a); return mat2(c,s,-s,c); }
// iState: x = walk phase, y = hit flash, z = attack 0..1, w = tint (0 none, <0 frozen porcelain, >0 dissolve)
void toyAnim(inout vec3 p, inout vec3 n, vec4 st){
  int id = int(aFx.z + 0.5); vec3 q = p - aPivot; float ph = aFx.w;
  if(id==1){ float a = sin(st.x + ph)*0.65; mat2 m=rot2(a); q.yz = m*q.yz; n.yz = m*n.yz; }
  else if(id==2){ float a = sin(st.x + ph)*0.38; mat2 m=rot2(a); q.xz = m*q.xz; n.xz = m*n.xz; q.y += max(0.0, cos(st.x+ph))*0.22*length(q.xz); }
  else if(id==3){ float a = sin(uTime*70.0 + ph)*0.75*sign(q.x); mat2 m=rot2(a); q.xy = m*q.xy; }
  else if(id==4){ mat2 m=rot2(uTime*22.0 + ph); q.xz = m*q.xz; n.xz = m*n.xz; }
  else if(id==5){ float a = st.z*0.75*ph; mat2 m=rot2(a); q.xz = m*q.xz; n.xz = m*n.xz; }
  else if(id==6){ q.y += sin(st.x + ph)*0.07; }
  else if(id==7){ mat2 m=rot2(uTime*14.0 + ph); q.xy = m*q.xy; n.xy = m*n.xy; }
  else if(id==8){ float a = sin(uTime*5.0 + ph)*0.35; mat2 m=rot2(a); q.xy = m*q.xy; n.xy = m*n.xy; }
  else if(id==9){ mat2 m=rot2(st.x + ph); q.yz = m*q.yz; n.yz = m*n.yz; }
  p = q + aPivot;
}
`;

function inject(shader: any, isDepth: boolean) {
  shader.uniforms.uTime = shared.uTime;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD);
  const st = `#ifdef USE_STATE\n vec4 toySt = iState;\n#else\n vec4 toySt = uState;\n#endif\n`;
  if (isDepth) {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${st} vec3 toyN = vec3(0.0,1.0,0.0); toyAnim(transformed, toyN, toySt); vFx = aFx; vState = toySt;`);
  } else {
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${st} vec3 toyP = position; toyAnim(toyP, objectNormal, toySt); vFx = aFx; vState = toySt;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = toyP;');
    shader.uniforms.uRim = shared.uRim; shader.uniforms.uRimK = shared.uRimK; shader.uniforms.uEye = shared.uEye;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vFx; varying vec4 vState; uniform vec3 uRim; uniform float uRimK; uniform vec4 uEye;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.16, vFx.x);')
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef FADE
        vec3 fv = -vViewPosition; if(uEye.w > 0.0 && fv.z > uEye.z + 1.6){ float dd = length(fv.xy * (uEye.z / fv.z) - uEye.xy); float keep = smoothstep(1.5, 3.6, dd) * 0.9 + 0.1; if(fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > keep) discard; }
        #endif
        if(vState.w < 0.0){ float g = dot(diffuseColor.rgb, vec3(0.3,0.59,0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(g*0.5+0.16, g*0.5+0.2, g*0.5+0.27), -vState.w*0.7); }`)
      .replace('#include <emissivemap_fragment>', `
        vec3 toyV = normalize(vViewPosition); float fr = pow(1.0 - clamp(dot(normalize(vNormal), toyV),0.0,1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * vFx.y + uRim * fr * uRimK * (0.35 + vFx.x);
        totalEmissiveRadiance += vec3(1.0,0.82,0.7) * vState.y;`);
  }
}

/** One plastic-toy material. `instState` = per-instance animation state attribute. */
export function toyMaterial(instState: boolean, uState?: { value: THREE.Vector4 }): { mat: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.FrontSide });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  const st = uState ?? { value: new THREE.Vector4() };
  for (const [m, d] of [[mat, false], [depth, true]] as const) {
    if (instState) m.defines = { ...(m.defines ?? {}), USE_STATE: 1 };
    m.onBeforeCompile = (sh: any) => { if (!instState) sh.uniforms.uState = st; inject(sh, d); };
    m.customProgramCacheKey = () => 'toy' + (instState ? 1 : 0) + (d ? 'd' : 'c');
  }
  return { mat, depth };
}

/** Growable instanced batch with per-instance state. Rewritten every frame by its owner. */
export class Batch {
  mesh: THREE.InstancedMesh;
  state: THREE.InstancedBufferAttribute;
  n = 0;
  constructor(geo: THREE.BufferGeometry, public max: number, opts: { cast?: boolean; receive?: boolean; fade?: boolean } = {}) {
    const { mat, depth } = toyMaterial(true); if (opts.fade) { mat.defines = { ...mat.defines, FADE: 1 }; mat.customProgramCacheKey = () => 'toy1f'; }
    const g = geo.clone();
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.state.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iState', this.state);
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = opts.cast ?? true; this.mesh.receiveShadow = opts.receive ?? true;
    this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  begin() { this.n = 0; }
  add(m: THREE.Matrix4, a = 0, b = 0, c = 0, d = 0) {
    if (this.n >= this.max) return;
    m.toArray(this.mesh.instanceMatrix.array as any, this.n * 16);
    const s = this.state.array as Float32Array, i = this.n * 4;
    s[i] = a; s[i + 1] = b; s[i + 2] = c; s[i + 3] = d;
    this.n++;
  }
  end() {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0;
    this.mesh.instanceMatrix.clearUpdateRanges(); this.mesh.instanceMatrix.addUpdateRange(0, this.n * 16);
    this.state.clearUpdateRanges(); this.state.addUpdateRange(0, this.n * 4);
    this.mesh.instanceMatrix.needsUpdate = true; this.state.needsUpdate = true;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.customDepthMaterial!.dispose(); this.mesh.dispose(); }
}
