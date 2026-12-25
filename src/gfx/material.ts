import * as THREE from 'three';
import { castBig } from './build';

/** Uniforms shared by every toy material in the game. */
export const shared = {
  uTime: { value: 0 },
  uRim: { value: new THREE.Color(0xffffff) },
  uRimK: { value: 0.35 },
  /** view-space position of the player (w = 1 during play): scenery in front of it is dithered away */
  uEye: { value: new THREE.Vector4() },
  /** pictures of plastic, metal, bark, cloth ... (see tiles.ts) */
  uDet: { value: null as THREE.Texture | null },
  /** moving shadows of leaves, clouds or a window frame; x scale, yz drift, w strength */
  uCook: { value: null as THREE.Texture | null }, uCookK: { value: new THREE.Vector4(0.04, 0, 0, 0) }, uSunXZ: { value: new THREE.Vector2() },
  /** towards the sun, and the colour of its light on smoke and puddles */
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uAir: { value: new THREE.Color(1, 1, 1) },
  /** 1 = phones: one detail picture per pixel instead of three */
  uLow: { value: 0 },
  /** what settles on scenery: colour and amount */
  uDust: { value: new THREE.Vector4() },
};
/** sunlight after shadows, dimmed by whatever hangs above; needs vWp (world position) */
export const COOK_HEAD = 'uniform sampler2D uCook; uniform vec4 uCookK; uniform vec2 uSunXZ;';
export const LIGHTS = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight );
  directLight.color *= mix(1.0, texture2D(uCook, (vWp.xz - uSunXZ*vWp.y)*uCookK.x + uCookK.yz).r, uCookK.w);`);

const VERT_HEAD = /* glsl */`
attribute vec4 aFx; attribute vec4 aPivot;
#ifdef USE_STATE
attribute vec4 iState;
#else
uniform vec4 uState;
#endif
uniform float uTime;
varying vec4 vFx; varying vec4 vState;
#ifndef DEPTH_ONLY
varying vec4 vOb; varying vec3 vOn, vTx, vTy, vWp;
#endif
mat2 rot2(float a){ float s=sin(a), c=cos(a); return mat2(c,s,-s,c); }
// iState: x = walk phase, y = hit flash, z = attack 0..1, w = tint (0 none, <0 frozen porcelain, >0 dissolve)
void toyAnim(inout vec3 p, inout vec3 n, vec4 st){
  int id = int(aFx.z + 0.5); vec3 q = p - aPivot.xyz; float ph = aFx.w;
  if(id==1){ float a = sin(st.x + ph)*0.65; mat2 m=rot2(a); q.yz = m*q.yz; n.yz = m*n.yz; }
  else if(id==2){ float a = sin(st.x + ph)*0.38; mat2 m=rot2(a); q.xz = m*q.xz; n.xz = m*n.xz; q.y += max(0.0, cos(st.x+ph))*0.22*length(q.xz); }
  else if(id==3){ float a = sin(uTime*70.0 + ph)*0.75*sign(q.x); mat2 m=rot2(a); q.xy = m*q.xy; }
  else if(id==4){ mat2 m=rot2(uTime*22.0 + ph); q.xz = m*q.xz; n.xz = m*n.xz; }
  else if(id==5){ float a = st.z*0.75*ph; mat2 m=rot2(a); q.xz = m*q.xz; n.xz = m*n.xz; }
  else if(id==6){ q.y += sin(st.x + ph)*0.07; }
  else if(id==7){ mat2 m=rot2(uTime*14.0 + ph); q.xy = m*q.xy; n.xy = m*n.xy; }
  else if(id==8){ float a = sin(uTime*5.0 + ph)*0.35; mat2 m=rot2(a); q.xy = m*q.xy; n.xy = m*n.xy; }
  else if(id==9){ mat2 m=rot2(st.x + ph); q.yz = m*q.yz; n.yz = m*n.yz; }
  p = q + aPivot.xyz;
}
`;

/** metres covered by one detail picture, per material, and how deep its relief looks */
const FRAG_HEAD = /* glsl */`
varying vec4 vFx; varying vec4 vState; varying vec4 vOb; varying vec3 vOn, vTx, vTy, vWp; uniform vec3 uRim; uniform float uRimK; uniform vec4 uEye, uDust; uniform float uLow; uniform highp sampler2DArray uDet; ${COOK_HEAD}
vec3 toyBump; float toyRough; int toyId; float toyDust;`;
function inject(shader: any, isDepth: boolean) {
  shader.uniforms.uTime = shared.uTime;
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + (isDepth ? '#define DEPTH_ONLY\n' : '') + VERT_HEAD);
  const st = `#ifdef USE_STATE\n vec4 toySt = iState;\n#else\n vec4 toySt = uState;\n#endif\n`;
  if (isDepth) {
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${st} vec3 toyN = vec3(0.0,1.0,0.0); toyAnim(transformed, toyN, toySt); vFx = aFx; vState = toySt;`);
  } else {
    shader.vertexShader = shader.vertexShader
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${st} vec3 toyP = position; toyAnim(toyP, objectNormal, toySt); vFx = aFx; vState = toySt;`)
      .replace('#include <begin_vertex>', 'vec3 transformed = toyP;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        mat4 toyM = modelMatrix;
        #ifdef USE_INSTANCING
        toyM = modelMatrix * instanceMatrix;
        #endif
        vWp = (toyM * vec4(transformed, 1.0)).xyz; float toyS = length(toyM[0].xyz); vOb = vec4(position * toyS, aPivot.w); vOn = normal;
        vTx = (viewMatrix * vec4(toyM[0].xyz / toyS, 0.0)).xyz; vTy = (viewMatrix * vec4(toyM[1].xyz / max(length(toyM[1].xyz), 1e-4), 0.0)).xyz;`);
    for (const k of ['uDet', 'uCook', 'uCookK', 'uSunXZ', 'uDust', 'uLow'] as const) shader.uniforms[k] = shared[k];
    shader.uniforms.uRim = shared.uRim; shader.uniforms.uRimK = shared.uRimK; shader.uniforms.uEye = shared.uEye;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(0.95, 0.14, vFx.x) + toyRough + toyDust * 0.5, 0.08, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = toyId == 1 ? 0.92 * (1.0 - toyDust) : toyId == 12 ? 0.7 * (1.0 - toyDust) : 0.0;')
      .replace('#include <normal_fragment_maps>', '{ float nl = length(toyBump); if(nl > 0.001) normal = normalize(normal + (vTx * toyBump.x + vTy * toyBump.y + cross(vTx, vTy) * toyBump.z)); }')
      .replace('#include <lights_fragment_begin>', LIGHTS)
      .replace('#include <color_fragment>', `#include <color_fragment>
        #ifdef FADE
        vec3 fv = -vViewPosition; if(uEye.w > 0.0 && fv.z > uEye.z + 1.6){ float dd = length(fv.xy * (uEye.z / fv.z) - uEye.xy); float keep = smoothstep(1.5, 3.6, dd) * 0.9 + 0.1; if(fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))) > keep) discard; }
        #endif
        { toyId = int(vOb.w + 0.5); float ds = toyId == 4 ? 0.42 : toyId == 10 ? 0.55 : 0.62; vec3 tw = abs(normalize(vOn)); tw *= tw; tw *= tw; tw /= tw.x + tw.y + tw.z; vec3 tp = vOb.xyz * ds; float tl = float(toyId);
          vec4 tx, ty, tz;
          if(uLow > 0.5) { vec3 gx = dFdx(tp), gy = dFdy(tp); float lv = 0.5 * log2(max(dot(gx, gx), dot(gy, gy)) + 1e-9) + log2(float(textureSize(uDet, 0).x)); tw = step(max(tw.yzx, tw.zxy), tw); tw = tw.x > 0.5 ? vec3(1,0,0) : tw.y > 0.5 ? vec3(0,1,0) : vec3(0,0,1); tx = ty = tz = textureLod(uDet, vec3(tw.x > 0.5 ? tp.zy : tw.y > 0.5 ? tp.xz : tp.xy, tl), lv); }
          else { tx = texture(uDet, vec3(tp.zy, tl)); ty = texture(uDet, vec3(tp.xz, tl)); tz = texture(uDet, vec3(tp.xy, tl)); }
          vec4 td = tx * tw.x + ty * tw.y + tz * tw.z; vec2 bx = (tx.rg * 2.0 - 1.0) * tw.x, by = (ty.rg * 2.0 - 1.0) * tw.y, bz = (tz.rg * 2.0 - 1.0) * tw.z;
          float lit = step(vFx.y, 0.9); toyBump = vec3(by.x + bz.x, bx.y + bz.y, bx.x + by.y) * lit; toyRough = td.a * lit; diffuseColor.rgb *= mix(1.0, td.b * 2.0, lit); toyDust = 0.0;
        #ifdef FADE
          float up = (vTx.y * vOn.x + vTy.y * vOn.y + cross(vTx, vTy).y * vOn.z); vec3 vu = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; up = dot(normalize(vTx * vOn.x + vTy * vOn.y + cross(vTx, vTy) * vOn.z), vu);
          toyDust = smoothstep(0.45, 0.95, up + (td.b - 0.45) * 0.9) * uDust.w * lit; diffuseColor.rgb = mix(diffuseColor.rgb, uDust.rgb * (0.75 + 0.5 * td.b), toyDust);
          diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(-0.05, 0.55, vOb.y));
        #endif
        }
        if(vState.w < 0.0){ float g = dot(diffuseColor.rgb, vec3(0.3,0.59,0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(g*0.5+0.16, g*0.5+0.2, g*0.5+0.27), -vState.w*0.7); }`)
      .replace('#include <emissivemap_fragment>', `
        vec3 toyV = normalize(vViewPosition); float fr = pow(1.0 - clamp(dot(normalize(vNormal), toyV),0.0,1.0), 3.0);
        totalEmissiveRadiance += diffuseColor.rgb * vFx.y * mix(1.0, 0.30 + 0.95 * pow(clamp(dot(normalize(vNormal), toyV), 0.0, 1.0), 1.7), step(0.9, vFx.y)) + uRim * fr * uRimK * (0.35 + vFx.x);
        totalEmissiveRadiance += vec3(1.0,0.82,0.7) * vState.y;
        #if NUM_DIR_LIGHTS > 0
        if(toyId >= 5 && toyId <= 7) totalEmissiveRadiance += diffuseColor.rgb * directionalLights[0].color * max(0.0, 0.25 - dot(normalize(vNormal), directionalLights[0].direction)) * (toyId == 5 ? 0.13 : 0.05);
        #endif`);
  }
}

// Same softness as the stock filter with 9 instead of 16 lookups per pixel, which pays for the detail pictures.
{
  const src = THREE.ShaderChunk.shadowmap_pars_fragment, a = src.indexOf('vec2 texelSize', src.indexOf('SHADOWMAP_TYPE_PCF_SOFT')), e = src.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )');
  if (a > 0 && e > a) THREE.ShaderChunk.shadowmap_pars_fragment = src.slice(0, a) + `vec2 st = shadowCoord.xy * shadowMapSize, sb = floor( st ), sf = st - sb; vec2 sd = 1.0 / shadowMapSize, sc = ( sb + 0.5 ) * sd; float sz = shadowCoord.z;
      vec3 r0 = vec3( texture2DCompare( shadowMap, sc - sd, sz ), texture2DCompare( shadowMap, sc + vec2( 0.0, -sd.y ), sz ), texture2DCompare( shadowMap, sc + vec2( sd.x, -sd.y ), sz ) );
      vec3 r1 = vec3( texture2DCompare( shadowMap, sc + vec2( -sd.x, 0.0 ), sz ), texture2DCompare( shadowMap, sc, sz ), texture2DCompare( shadowMap, sc + vec2( sd.x, 0.0 ), sz ) );
      vec3 r2 = vec3( texture2DCompare( shadowMap, sc + vec2( -sd.x, sd.y ), sz ), texture2DCompare( shadowMap, sc + vec2( 0.0, sd.y ), sz ), texture2DCompare( shadowMap, sc + sd, sz ) );
      vec3 sw = vec3( 1.0 - sf.x, 1.0, sf.x ); shadow = ( dot( r0, sw ) * ( 1.0 - sf.y ) + dot( r1, sw ) + dot( r2, sw ) * sf.y ) * 0.25;
    ` + src.slice(e);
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
  constructor(geo: THREE.BufferGeometry, public max: number, opts: { cast?: boolean; receive?: boolean; fade?: boolean; crowd?: boolean } = {}) {
    const { mat, depth } = toyMaterial(true); if (opts.fade) { mat.defines = { ...mat.defines, FADE: 1 }; mat.customProgramCacheKey = () => 'toy1f'; }
    const g = geo.clone();
    this.state = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.state.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iState', this.state);
    this.mesh = new THREE.InstancedMesh(g, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = opts.cast ?? true; this.mesh.receiveShadow = opts.receive ?? true;
    this.mesh.frustumCulled = false; this.mesh.count = 0; g.userData = geo.userData; castBig(this.mesh, opts.crowd);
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
