// Końcowy obraz dla wszystkich widoków 3D: poświata, smugi słońca, mapowanie tonów, winieta i poziomy jakości.
// Poziom 2 = pełny, 1 = średni, 0 = lekki (rysowanie wprost na ekran, bez cieni i poświaty). W trybie „auto”
// gra sama schodzi niżej, gdy brakuje klatek (przeglądarka TV), i zapamiętuje poziom.
import * as THREE from 'three';

type Level = 0 | 1 | 2;
export type GfxMode = 'auto' | Level;
const KEY = 'goniec-gfx';

/** Krzywa tonów: kolory do ~0,55 zostają jak w palecie, jaśniejsze miękko dochodzą do bieli (bez białych plam). */
const TONE = 'vec3 CustomToneMapping( vec3 c ) { c *= toneMappingExposure; vec3 k = max( c - 0.55, 0.0 ); return min( c, vec3( 0.55 ) ) + 0.45 * ( 1.0 - exp( - k / 0.45 ) ); }';
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\s*\([^)]*\)\s*{[^}]*}/, TONE);

let r: THREE.WebGLRenderer;
let level: Level = 2, mode: GfxMode = 'auto', hdr = false;
export const quality = () => level;
export const gfxMode = () => mode;
export const gfxRenderer = () => r;
/** Typ tekstur o rozszerzonym zakresie jasności (gdy karta ich nie umie: zwykłe 8 bitów i poziom 0). */
export const hdrType = () => (hdr ? THREE.HalfFloatType : THREE.UnsignedByteType);

const store = (s?: string) => { try { if (s === undefined) return localStorage.getItem(KEY); localStorage.setItem(KEY, s); } catch { /* brak pamięci przeglądarki */ } return null; };

export function initGfx(renderer: THREE.WebGLRenderer) {
  r = renderer;
  r.toneMapping = THREE.CustomToneMapping;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
  const [m, l] = (store() ?? (matchMedia('(pointer: coarse)').matches ? 'auto:1' : 'auto:2')).split(':'), url = new URLSearchParams(location.search).get('q');
  level = Math.max(0, Math.min(2, Number(url ?? l) || 0)) as Level;
  mode = url !== null || m === 'man' ? level : 'auto';
  if (!hdr) level = 0;
  if ((import.meta as any).env?.DEV) Object.assign(window, { __gfx: stats });
}

/** Wybór z menu: „auto” zaczyna od pełnej jakości i schodzi w razie potrzeby. */
export function setGfx(m: GfxMode) {
  mode = m; level = hdr ? (m === 'auto' ? 2 : m) : 0;
  store(m === 'auto' ? 'auto:2' : `man:${m}`);
  slow = 0; frames = 0; warm = 0; from = 0;
}

// ---------------------------------------------------------------- pomiar płynności
export const stats = { fps: 0, calls: 0, tris: 0, level: 2 as number };
let last = 0, from = 0, frames = 0, slow = 0, warm = 0;
function measure() {
  const now = performance.now(), gap = now - last;
  last = now;
  if (gap > 400 || !from) { from = now; frames = 0; return; }   // karta była schowana albo wczytywanie
  frames++;
  if (now - from < 2000) return;
  stats.fps = Math.round(frames / (now - from) * 1000);
  from = now; frames = 0;
  if (mode !== 'auto' || level === 0 || ++warm < 2) return;     // pierwsze 2 s: kompilacja shaderów
  slow = stats.fps < 45 ? slow + 1 : 0;
  if (slow < 2) return;                                         // ~4 s za wolno: poziom niżej
  level = (level - 1) as Level; slow = 0; warm = 0;
  store(`auto:${level}`);
}

// ---------------------------------------------------------------- przebiegi pełnoekranowe
const tri = new THREE.BufferGeometry();
tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const fsScene = new THREE.Scene(), fsCam = new THREE.Camera(), fsMesh = new THREE.Mesh(tri);
fsMesh.frustumCulled = false;
fsScene.add(fsMesh);

export function pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform>) {
  return new THREE.ShaderMaterial({
    uniforms, fragmentShader: `varying vec2 vUv;\n${fragmentShader}`, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
  });
}
export function blit(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
  const old = r.getRenderTarget();
  fsMesh.material = m;
  r.setRenderTarget(to);
  r.render(fsScene, fsCam);
  r.setRenderTarget(old);
}

interface Post { main: THREE.WebGLRenderTarget; down: THREE.WebGLRenderTarget[]; up: THREE.WebGLRenderTarget[]; rays: THREE.WebGLRenderTarget; level: Level }
let post: Post | null = null;
const rt = (w: number, h: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(w, h, { type: hdrType(), depthBuffer: false, ...o });
function targets(): Post {
  const { x: w, y: h } = r.getSize(new THREE.Vector2());
  if (post?.level === level && post.main.width === w && post.main.height === h) return post;
  if (post) for (const t of [post.main, ...post.down, ...post.up, post.rays]) t.dispose();
  const sizes = Array.from({ length: level === 2 ? 5 : 4 }, (_, i) => [Math.round(w / 2 ** (i + (level === 2 ? 1 : 2))), Math.round(h / 2 ** (i + (level === 2 ? 1 : 2)))]);
  return (post = {
    level, main: rt(w, h, { depthBuffer: true, samples: level === 2 ? 4 : 0 }),
    down: sizes.map(([a, b]) => rt(a, b)), up: sizes.slice(0, -1).map(([a, b]) => rt(a, b)), rays: rt(320, 180),
  });
}

const U = () => ({ value: null as unknown });
const bright = pass(`uniform sampler2D t; uniform vec2 px;
  vec3 s( vec2 o ) { vec3 c = min( texture2D( t, vUv + o * px ).rgb, vec3( 12.0 ) ); float l = max( c.r, max( c.g, c.b ) ); return c * smoothstep( 0.85, 1.7, l ) / ( 1.0 + l * 0.12 ); }
  void main() { gl_FragColor = vec4( ( s( vec2( -1.0, -1.0 ) ) + s( vec2( 1.0, -1.0 ) ) + s( vec2( -1.0, 1.0 ) ) + s( vec2( 1.0, 1.0 ) ) ) * 0.25, 1.0 ); }`, { t: U(), px: U() });
const downM = pass(`uniform sampler2D t; uniform vec2 px;
  void main() { vec3 c = texture2D( t, vUv ).rgb * 4.0;
    c += texture2D( t, vUv + px ).rgb + texture2D( t, vUv - px ).rgb + texture2D( t, vUv + vec2( px.x, -px.y ) ).rgb + texture2D( t, vUv - vec2( px.x, -px.y ) ).rgb;
    gl_FragColor = vec4( c / 8.0, 1.0 ); }`, { t: U(), px: U() });
const upM = pass(`uniform sampler2D t, d; uniform vec2 px;
  void main() { vec3 c = texture2D( t, vUv + vec2( px.x * 2.0, 0.0 ) ).rgb + texture2D( t, vUv - vec2( px.x * 2.0, 0.0 ) ).rgb + texture2D( t, vUv + vec2( 0.0, px.y * 2.0 ) ).rgb + texture2D( t, vUv - vec2( 0.0, px.y * 2.0 ) ).rgb;
    c += 2.0 * ( texture2D( t, vUv + px ).rgb + texture2D( t, vUv - px ).rgb + texture2D( t, vUv + vec2( px.x, -px.y ) ).rgb + texture2D( t, vUv - vec2( px.x, -px.y ) ).rgb );
    gl_FragColor = vec4( c / 12.0 + texture2D( d, vUv ).rgb * 0.7, 1.0 ); }`, { t: U(), d: U(), px: U() });
/** Smugi światła: rozmycie jasnego nieba od tarczy słońca; drzewa po drodze rzucają w nich cień. */
const raysM = pass(`uniform sampler2D t; uniform vec2 sun;
  void main() { vec2 st = ( sun - vUv ) / 20.0, p = vUv; float w = 1.0; vec3 c = vec3( 0.0 );
    for ( int i = 0; i < 20; i ++ ) { c += min( texture2D( t, p ).rgb, vec3( 3.0 ) ) * w; p += st; w *= 0.93; }
    gl_FragColor = vec4( c / 14.0, 1.0 ); }`, { t: U(), sun: { value: new THREE.Vector2() } });
const finalM = pass(`uniform sampler2D t, b, g; uniform float bloom, rays, sat, vig, toneMappingExposure, seed; uniform vec3 lift;
  ${TONE}
  void main() {
    vec3 c = texture2D( t, vUv ).rgb + texture2D( b, vUv ).rgb * bloom + texture2D( g, vUv ).rgb * rays;
    vec2 q = vUv - 0.5;
    c *= 1.0 - vig * smoothstep( 0.18, 0.62, dot( q, q ) * 1.6 );
    c = CustomToneMapping( c );
    float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
    c = max( mix( vec3( l ), c, sat ), 0.0 );
    c += lift * ( 1.0 - l ) * ( 1.0 - l );
    gl_FragColor = sRGBTransferOETF( vec4( c, 1.0 ) );
    gl_FragColor.rgb += ( fract( sin( dot( gl_FragCoord.xy + seed, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5 ) / 200.0;
  }`, { t: U(), b: U(), g: U(), bloom: { value: 0 }, rays: { value: 0 }, sat: { value: 1 }, vig: { value: 0 }, seed: { value: 0 }, toneMappingExposure: { value: 1 }, lift: { value: new THREE.Color(0) } });

/** Ustawienia sceny dla obrazu końcowego (scene.userData.grade). */
export interface Grade { exposure?: number; bloom?: number; rays?: number; sat?: number; vig?: number; lift?: number; sun?: THREE.Vector3; light?: THREE.DirectionalLight }
const v = new THREE.Vector3(), dir = new THREE.Vector3();

/** Rysuje klatkę sceny na ekranie; jedyne miejsce, w którym widoki 3D wołają renderer. */
export function present(scene: THREE.Scene, camera: THREE.PerspectiveCamera) {
  measure();
  const g = (scene.userData.grade ?? {}) as Grade;
  if (g.light) g.light.castShadow = level > 0;
  r.toneMappingExposure = g.exposure ?? 1;
  if (level === 0) {
    r.setRenderTarget(null);
    r.render(scene, camera);
    Object.assign(stats, { calls: r.info.render.calls, tris: r.info.render.triangles, level });
    return;
  }
  const p = targets();
  r.setRenderTarget(p.main);
  r.render(scene, camera);
  Object.assign(stats, { calls: r.info.render.calls, tris: r.info.render.triangles, level });
  const px = (m: THREE.ShaderMaterial, t: THREE.WebGLRenderTarget) => { m.uniforms.t.value = t.texture; m.uniforms.px.value = v2.set(1 / t.width, 1 / t.height); };
  px(bright, p.main); blit(bright, p.down[0]);
  for (let i = 1; i < p.down.length; i++) { px(downM, p.down[i - 1]); blit(downM, p.down[i]); }
  let top = p.down[p.down.length - 1];
  for (let i = p.up.length - 1; i >= 0; i--) { px(upM, top); upM.uniforms.d.value = p.down[i].texture; blit(upM, p.up[i]); top = p.up[i]; }
  // Smugi tylko, gdy słońce jest przed kamerą i blisko kadru.
  let k = 0;
  if (level === 2 && g.sun && (g.rays ?? 0) > 0) {
    camera.getWorldDirection(dir);
    const front = dir.dot(g.sun);
    if (front > 0.2) {
      v.copy(g.sun).multiplyScalar(200).add(camera.position).project(camera);
      raysM.uniforms.sun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
      k = (g.rays ?? 0) * Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y)) / 2.2);
      if (k > 0) { raysM.uniforms.t.value = p.down[1].texture; blit(raysM, p.rays); }
    }
  }
  const u = finalM.uniforms;
  u.t.value = p.main.texture; u.b.value = top.texture; u.g.value = p.rays.texture;
  u.bloom.value = g.bloom ?? 0.35; u.rays.value = k; u.sat.value = g.sat ?? 1.08; u.vig.value = g.vig ?? 0.35;
  u.toneMappingExposure.value = g.exposure ?? 1; u.lift.value.setHex(g.lift ?? 0); u.seed.value = (u.seed.value + 7.3) % 61;
  blit(finalM, null);
}
const v2 = new THREE.Vector2();
