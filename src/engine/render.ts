import * as THREE from 'three';
import { lod } from '../gfx/build';
import { shared } from '../gfx/material';

const fsVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export interface Grade { exposure: number; lift: number; gain: number; sat: number; contrast: number; vignette: number; bloom: number }

export class Renderer {
  gl: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  cam = new THREE.PerspectiveCamera(32, 2, 1, 160);
  sun = new THREE.DirectionalLight(0xffffff, 3);
  hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  points: THREE.PointLight[] = [];
  private rt!: THREE.WebGLRenderTarget; private a!: THREE.WebGLRenderTarget; private b!: THREE.WebGLRenderTarget; private c!: THREE.WebGLRenderTarget; private d!: THREE.WebGLRenderTarget;
  private quad: THREE.Mesh; private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private down: THREE.ShaderMaterial; private blur: THREE.ShaderMaterial; private comp: THREE.ShaderMaterial;
  w = 0; h = 0; dpr = 1; quality = 2;
  /** 0..1: red edge when hurt, white flash, focus of the tilt-shift band (screen y, 0 bottom) */
  fx = { hurt: 0, flash: 0, focus: 0.5, tilt: 1, desat: 0, fade: 0 };

  constructor(public canvas: HTMLCanvasElement) {
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    this.gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.gl.shadowMap.enabled = true; this.gl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.gl.info.autoReset = false;
    const s = this.sun; s.castShadow = true; s.shadow.mapSize.set(1536, 1536);
    s.shadow.camera.near = 1; s.shadow.camera.far = 90; s.shadow.bias = -0.0009; s.shadow.normalBias = 0.07; s.shadow.radius = 2;
    this.scene.add(s, s.target, this.hemi);
    for (let i = 0; i < 3; i++) { const p = new THREE.PointLight(0xffaa55, 0, 14, 1.6); this.points.push(p); this.scene.add(p); }
    this.scene.fog = new THREE.Fog(0x88aa99, 34, 80);
    const mk = (frag: string, uniforms: any) => new THREE.ShaderMaterial({ vertexShader: fsVert, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
    this.down = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = vec3(0.0); 
      c += min(texture2D(t, vUv+px*vec2(-1.,-1.)).rgb, vec3(12.)); c += min(texture2D(t, vUv+px*vec2(1.,-1.)).rgb, vec3(12.)); c += min(texture2D(t, vUv+px*vec2(-1.,1.)).rgb, vec3(12.)); c += min(texture2D(t, vUv+px*vec2(1.,1.)).rgb, vec3(12.)); c*=0.25;
      gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.blur = mk(`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t,vUv).rgb*0.227027; 
      c += (texture2D(t,vUv+px*1.3846).rgb + texture2D(t,vUv-px*1.3846).rgb)*0.316216; c += (texture2D(t,vUv+px*3.2308).rgb + texture2D(t,vUv-px*3.2308).rgb)*0.070270; gl_FragColor = vec4(c,1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.comp = mk(`varying vec2 vUv; uniform sampler2D t, tb, tw; uniform float bloom, vig, exposure, lift, gain, sat, contrast, hurt, flash, focus, tilt, desat, fade; uniform vec2 px; uniform float time;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
      void main(){
        float d = abs(vUv.y - focus); float k = smoothstep(0.30, 0.72, d) * tilt;
        vec3 sh = texture2D(t, vUv).rgb; vec3 bl = texture2D(tb, vUv).rgb; vec3 wide = texture2D(tw, vUv).rgb;
        vec3 c = mix(sh + clamp(sh - bl, -0.25, 0.25) * 0.22, bl, k); c = max(c, 0.0);
        vec3 br = max(wide - 0.85, 0.0) + max(bl - 1.1, 0.0)*0.6; c += br * bloom;
        c = aces(c * exposure);
        c = pow(c, vec3(1.0/2.2)); c = (c - 0.5) * contrast + 0.5; c = c*gain + lift;
        float l = dot(c, vec3(0.299,0.587,0.114)); c = mix(vec3(l), c, sat * (1.0-desat));
        vec2 q = vUv - 0.5; float v = dot(q*vec2(1.05,1.15), q*vec2(1.05,1.15)); c *= 1.0 - v*vig;
        c = mix(c, vec3(0.75,0.05,0.03), smoothstep(0.12,0.5,v)*hurt*0.8);
        c = mix(c, vec3(1.0,0.97,0.9), flash); c *= 1.0 - fade;
        gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, tb: { value: null }, tw: { value: null }, px: { value: new THREE.Vector2() }, time: shared.uTime, bloom: { value: 0.6 }, vig: { value: 0.9 }, exposure: { value: 1 }, lift: { value: 0 }, gain: { value: 1 }, sat: { value: 1.1 }, contrast: { value: 1.05 }, hurt: { value: 0 }, flash: { value: 0 }, focus: { value: 0.5 }, tilt: { value: 1 }, desat: { value: 0 }, fade: { value: 0 } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.comp); this.quad.frustumCulled = false; this.qs.add(this.quad);
    this.resize();
  }
  private env: THREE.WebGLRenderTarget | null = null; private envId = '';
  /** What shiny things reflect: the planet's own sky, a low sun and a few bright openings instead of a studio. */
  setEnv(id: string, c: [number, number, number, number], sun: [number, number, number]) {
    if (this.envId === id) return; this.envId = id; const k = (h: number) => ({ value: new THREE.Color(h) });
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { a: k(c[0]), b: k(c[1]), g: k(c[2]), s: k(c[3]), d: { value: new THREE.Vector3(...sun).normalize() } }, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 v; uniform vec3 a,b,g,s,d; void main(){ vec3 n = normalize(v); float y = n.y; vec3 c = y > 0.0 ? mix(b, a, pow(y,0.6)) : mix(b*0.55, g*0.6, smoothstep(0.0,-0.35,y)); float k = max(0.0,dot(n,d)); c += s*(pow(k,6.0)*0.9 + pow(k,60.0)*14.0);
        float an = atan(n.z,n.x); c += b*smoothstep(0.12,0.2,y)*smoothstep(0.62,0.5,y)*smoothstep(0.55,0.75,sin(an*3.0+1.0))*2.2; c *= 1.0-0.6*smoothstep(0.06,0.0,y)*smoothstep(-0.12,0.0,y)*(0.5+0.5*sin(an*17.0)*sin(an*7.0)); gl_FragColor = vec4(c,1.0); }` });
    const sc = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 20); sc.add(new THREE.Mesh(g, m)); const pm = new THREE.PMREMGenerator(this.gl), old = this.env; this.env = pm.fromScene(sc, 0.02); this.scene.environment = this.env.texture; pm.dispose(); g.dispose(); m.dispose(); old?.dispose();
  }
  grade(g: Grade) { const u = this.comp.uniforms; u.exposure.value = g.exposure; u.lift.value = g.lift; u.gain.value = g.gain; u.sat.value = g.sat; u.contrast.value = g.contrast; u.vig.value = g.vignette * 0.55; u.bloom.value = g.bloom; }
  setQuality(q: number) {
    this.quality = q; lod.low = q === 0; lod.mid = q < 2; shared.uLow.value = q < 2 ? 1 : 0;
    const sm = [1024, 1536, 2048][q]; this.sun.shadow.mapSize.set(sm, sm); this.sun.shadow.map?.dispose(); (this.sun.shadow as any).map = null;
    this.gl.shadowMap.type = q === 0 ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    this.resize(true);
  }
  resize(force = false) {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth), h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const cap = [1.15, 1.5, 2.1][this.quality];
    const dpr = Math.min(window.devicePixelRatio || 1, cap);
    if (!force && w === this.w && h === this.h && dpr === this.dpr) return false;
    this.w = w; this.h = h; this.dpr = dpr;
    this.gl.setPixelRatio(dpr); this.gl.setSize(w, h, false);
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    for (const r of [this.rt, this.a, this.b, this.c, this.d]) r?.dispose();
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.quality === 0 ? 2 : 4 });
    this.a = new THREE.WebGLRenderTarget(W >> 2, H >> 2, o); this.b = new THREE.WebGLRenderTarget(W >> 2, H >> 2, o);
    this.c = new THREE.WebGLRenderTarget(W >> 4, H >> 4, o); this.d = new THREE.WebGLRenderTarget(W >> 4, H >> 4, o); return true;
  }
  private pass(m: THREE.ShaderMaterial, src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget | null, px: [number, number]) {
    m.uniforms.t.value = src.texture; m.uniforms.px.value.set(px[0], px[1]);
    this.quad.material = m; this.gl.setRenderTarget(dst); this.gl.render(this.qs, this.qc);
  }
  render() {
    const g = this.gl; g.info.reset();
    g.setRenderTarget(this.rt); g.render(this.scene, this.cam);
    const { rt, a, b, c, d } = this;
    this.pass(this.down, rt, a, [1 / rt.width, 1 / rt.height]);
    this.pass(this.blur, a, b, [1 / a.width, 0]); this.pass(this.blur, b, a, [0, 1 / a.height]);
    this.pass(this.down, a, c, [1 / a.width, 1 / a.height]);
    this.pass(this.blur, c, d, [1.2 / c.width, 0]); this.pass(this.blur, d, c, [0, 1.2 / c.height]);
    const u = this.comp.uniforms; u.tb.value = a.texture; u.tw.value = c.texture;
    u.hurt.value = this.fx.hurt; u.flash.value = this.fx.flash; u.focus.value = this.fx.focus; u.tilt.value = this.fx.tilt; u.desat.value = this.fx.desat; u.fade.value = this.fx.fade;
    this.pass(this.comp, rt, null, [1 / rt.width, 1 / rt.height]);
  }
}
