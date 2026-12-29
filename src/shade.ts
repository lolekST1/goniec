// Wspólne cieniowanie scen 3D: szum, falowanie terenu, przewijanie instancji na karcie graficznej,
// trawa/ziemia/ścieżka, światło na krawędziach postaci i złoto. Bez reguł gry.
import * as THREE from 'three';
import { blit, gfxRenderer, pass } from './gfx.ts';

export const NOISE = `
float h21( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float pn( vec2 p, float per ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  vec2 a = mod( i, per ), b = mod( i + 1.0, per );
  return mix( mix( h21( a ), h21( vec2( b.x, a.y ) ), f.x ), mix( h21( vec2( a.x, b.y ) ), h21( b ), f.x ), f.y ); }
float fbm( vec2 p, float per ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 6; i ++ ) { s += a * pn( p, per ); p = p * 2.0 + 7.0; per *= 2.0; a *= 0.5; } return s; }
`;

let noise: THREE.WebGLRenderTarget | null = null;
/** Powtarzalny szum liczony raz na karcie: r = łagodny, g = drobny, b = kamyki, a = włókna. */
export function noiseTexture() {
  if (noise) return noise.texture;
  noise = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  const m = pass(`${NOISE}
    float cell( vec2 p, float per ) { vec2 i = floor( p ), f = fract( p ); float d = 1.0;
      for ( int y = -1; y <= 1; y ++ ) for ( int x = -1; x <= 1; x ++ ) { vec2 o = vec2( float( x ), float( y ) ), c = mod( i + o, per );
        vec2 q = o + vec2( h21( c + 3.7 ), h21( c + 9.1 ) ) - f; d = min( d, dot( q, q ) ); } return sqrt( d ); }
    void main() {
      float a = fbm( vUv * 5.0, 5.0 ), b = fbm( vUv * 22.0 + 3.0, 22.0 );
      float c = 1.0 - smoothstep( 0.1, 0.42, cell( vUv * 26.0, 26.0 ) );
      float d = fbm( vec2( vUv.x * 90.0, vUv.y * 14.0 ) + a * 2.0, 90.0 );
      gl_FragColor = vec4( smoothstep( 0.2, 0.8, a ), smoothstep( 0.2, 0.8, b ), c, smoothstep( 0.2, 0.8, d ) );
    }`, {});
  blit(m, noise);
  m.dispose();
  return noise.texture;
}

// ---------------------------------------------------------------- przewijanie i teren
/** Uniformy jednej sceny: X = przebyta droga, O = z świata, w którym leży początek odcinka, T = czas. */
export interface Scroll {
  uX: { value: number }; uO: { value: number }; uT: { value: number }; uEdge: { value: number }; uRiver: { value: number };
  uN: { value: THREE.Texture }; uWind: { value: number };
  uGap: { value: THREE.Vector3 }; uLake: { value: number };
  uS: { value: number };   // droga bez zawijania (fale jadą razem z lądem)
}
export const scroll = (o: number, edge: number, wind = 1): Scroll => ({
  uX: { value: 0 }, uO: { value: o }, uT: { value: 0 }, uEdge: { value: edge }, uRiver: { value: 0 }, uN: { value: noiseTexture() }, uWind: { value: wind },
  uGap: { value: new THREE.Vector3(1e4, 0, 0) }, uLake: { value: 0 }, uS: { value: 0 },
});

/** Wysokość terenu nad torem: płasko przy ścieżce, dalej pagórki; okres 120 m (VIEW). */
export const HILLS = `
uniform vec3 uGap;   // rozstaj: z świata, przecinka w lewo, przecinka w prawo
uniform float uLake; // 1 = jezioro po obu stronach drogi, z zatoczkami; przy rozstaju brzeg się odsuwa
float hgt( float x, float s, float wz ) { float k = 6.2831853 / 120.0, ax = abs( x ), a = smoothstep( uEdge + 0.5, uEdge + 13.0, ax );
  float h = a * ( 1.3 + 1.0 * sin( s * k * 3.0 + x * 0.11 ) + 0.7 * sin( s * k * 5.0 - x * 0.17 + 2.0 ) + 0.4 * sin( s * k * 11.0 + x * 0.35 ) ) + smoothstep( 24.0, 85.0, ax ) * 13.0;
  float shore = ax + 3.2 * sin( s * k * 2.0 + ( x < 0.0 ? 0.0 : 2.4 ) ) + 1.2 * sin( s * k * 7.0 + x );
  h = mix( h, -1.9, uLake * smoothstep( uEdge + 2.0, uEdge + 7.5, shore ) * smoothstep( 66.0, 48.0, ax ) * smoothstep( 13.0, 27.0, abs( wz - uGap.x ) ) );
  h *= 1.0 - smoothstep( 13.0, 5.0, abs( wz - uGap.x ) ) * ( x < 0.0 ? uGap.y : uGap.z );
  return mix( h, -1.6, uRiver * smoothstep( 14.6, 12.2, abs( wz + 15.0 ) ) ); }`;
/** Dolina pod lotem: łagodne wzgórza, po bokach góry; okres 300 m. */
export const VALLEY = `
float hgt( float x, float s, float wz ) { float k = 6.2831853 / 300.0; float rv = 16.0 * sin( s * k ) + 7.0 * sin( s * k * 3.0 + 1.0 ), ax = abs( x - rv * 0.4 );
  float bank = smoothstep( 5.0, 13.0, abs( x - rv ) );
  float h = bank * ( 1.2 + 0.9 * sin( s * k * 7.0 + x * 0.09 ) + 0.8 * sin( s * k * 13.0 - x * 0.14 ) ) - 1.4 * ( 1.0 - bank );
  float m = smoothstep( 55.0, 150.0, ax );
  float r1 = 1.0 - abs( sin( s * k * 4.0 + x * 0.035 + 1.7 * sin( s * k * 3.0 ) ) ), r2 = 1.0 - abs( sin( s * k * 9.0 - x * 0.06 ) ), r3 = 1.0 - abs( sin( s * k * 21.0 + x * 0.13 ) );
  return h - 2.2 + m * ( 14.0 + 34.0 * r1 + 17.0 * r2 + 6.0 * r3 ); }`;

const HEAD = (height: string) => `uniform float uX, uO, uT, uEdge, uRiver, uWind;\n${height}\n`;

export interface PropOpts { len: number; height?: string; wind?: number; tint?: boolean; fade?: number; min?: number }

/** Instancje rozstawione w (x, S): karta sama przewija je z biegiem, stawia na terenie i kołysze na wietrze. */
export function patchProps<T extends THREE.Material>(mat: T, sc: Scroll, o: PropOpts): T {
  const height = o.height ?? HILLS, L = o.len.toFixed(1), wind = (o.wind ?? 0).toFixed(4);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, sc);
    sh.vertexShader = HEAD(height) + (o.tint ? 'attribute float aTint;\n' : '') + sh.vertexShader
      .replace('#include <project_vertex>', `
        vec3 ip = instanceMatrix[ 3 ].xyz;
        float sz = mod( ip.z - uX, ${L} ), wz = uO - sz;
        transformed *= smoothstep( ${L}, ${L} * ${(o.fade ?? 0.94).toFixed(2)}, sz );
        if ( abs( wz - uGap.x ) < 4.6 && ( ip.x < 0.0 ? uGap.y : uGap.z ) > 0.5 ) transformed *= 0.0;
        vec4 wPos = instanceMatrix * vec4( transformed, 1.0 );
        wPos.z += wz - ip.z;
        float gy = hgt( ip.x, uX + sz, wz );
        wPos.y += gy < ${(o.min ?? -1).toFixed(2)} ? -60.0 : gy;
        float wy = max( 0.0, wPos.y - gy ), gust = 0.6 + 0.4 * sin( uT * 0.7 + ip.x * 0.08 + ( uX + sz ) * 0.1 );
        wPos.xz += uWind * ${wind} * wy * wy * gust * vec2( sin( uT * 1.9 + ip.x + ip.z ), 0.5 * cos( uT * 1.5 + ip.z ) );
        vec4 mvPosition = viewMatrix * wPos;
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', 'vec4 worldPosition = wPos;');
    // Liście i źdźbła z obu stron świecą tak samo (bez odwracania normalnej).
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
    if (o.tint) sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb = color.rgb * mix( vec3( 1.0 ), instanceColor.rgb, aTint );
        #endif`);
  };
  mat.customProgramCacheKey = () => `props:${height.length}:${L}:${wind}:${o.tint}:${o.fade}`;
  return mat;
}

/** Siatka terenu przewijana w vertex shaderze (wierzchołki trzymają się podłoża, nie pływają). */
export function terrain(sc: Scroll, o: { w: number; d: number; back: number; cell: number; height?: string; colors: [number, number, number]; snow?: number; rock?: number; wet?: number }) {
  const nx = Math.round(o.w / (o.cell * 1.2)), nz = Math.round(o.d / o.cell);
  const geo = new THREE.PlaneGeometry(o.w, o.d, nx, nz).rotateX(-Math.PI / 2).translate(0, 0, o.back - o.d / 2);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const height = o.height ?? HILLS, cell = o.cell.toFixed(2);
  const u = { uA: { value: new THREE.Color(o.colors[0]) }, uB: { value: new THREE.Color(o.colors[1]) }, uC: { value: new THREE.Color(o.colors[2]) }, uRock: { value: new THREE.Color(o.rock ?? 0x6e6a66) }, uSnow: { value: o.snow ?? 1e4 } };
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, sc, u);
    sh.vertexShader = HEAD(height) + 'varying vec3 vS;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', `
        float tz = position.z + mod( uX, ${cell} ) , tw = tz + uO, ts = uX - tz;
        float ty = hgt( position.x, ts, tw );
        vec3 objectNormal = normalize( vec3( hgt( position.x - 0.7, ts, tw ) - hgt( position.x + 0.7, ts, tw ), 1.4, hgt( position.x, ts + 0.7, tw - 0.7 ) - hgt( position.x, ts - 0.7, tw + 0.7 ) ) );
        vS = vec3( position.x, ty, ts );`)
      .replace('#include <begin_vertex>', 'vec3 transformed = vec3( position.x, ty, tw );');
    sh.fragmentShader = 'uniform sampler2D uN; uniform vec3 uA, uB, uC, uRock; uniform float uSnow, uT; varying vec3 vS;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 gp = vec2( vS.x, vS.z );
        vec4 n1 = texture2D( uN, gp / 30.0 ), n2 = texture2D( uN, gp / 7.5 ), n3 = texture2D( uN, gp / 2.0 );
        vec3 g = mix( uA, uB, smoothstep( 0.3, 0.7, n1.r * 0.7 + n2.r * 0.3 ) );
        g = mix( g, uC, smoothstep( 0.55, 0.85, n1.g * 0.5 + n2.r * 0.5 ) * 0.7 );
        g *= 0.72 + 0.36 * n2.g + 0.24 * n3.a;
        float slope = 1.0 - normalize( cross( dFdx( vS ), dFdy( vS ) ) ).y;
        slope = 1.0 - abs( 1.0 - slope );
        g = mix( g, uRock * ( 0.6 + 0.7 * n2.g ), smoothstep( 0.16, 0.4, slope + ( n2.r - 0.5 ) * 0.2 ) * step( 0.0, vS.y - 6.0 ) );
        g = mix( g, vec3( 0.92, 0.95, 1.0 ), smoothstep( uSnow - 5.0, uSnow + 5.0, vS.y + ( n1.g - 0.5 ) * 22.0 - slope * 16.0 ) );
        g = mix( g, uRock * 0.45, smoothstep( ${(o.wet ?? -0.15).toFixed(2)}, ${((o.wet ?? -0.15) - 0.65).toFixed(2)}, vS.y ) );
        float cl = texture2D( uN, gp / 60.0 + uT * 0.004 ).r;
        diffuseColor.rgb = g * ( 0.74 + 0.36 * smoothstep( 0.35, 0.6, cl ) );`);
  };
  mat.customProgramCacheKey = () => `terrain:${height.length}:${cell}`;
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false; m.receiveShadow = true;
  return m;
}

/** Ubita ścieżka z postrzępionymi brzegami; lanes = środki i półszerokości pasów w metrach, pierwszy to pas główny. */
/** end: z, za którym droga się kończy (rozstaj). */
export function pathMaterial(uX: { value: number }, base: number, lane: number, lanes: [number, number][], end: { value: number } = { value: -1e4 }) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const u = { uN: { value: noiseTexture() }, uP: uX, uEnd: end, uA: { value: new THREE.Color(base) }, uB: { value: new THREE.Color(lane) } };
  const d = lanes.map(([c, w]) => `( abs( px - ( ${c.toFixed(3)} ) ) - ${w.toFixed(3)} )`);
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'attribute float aX; uniform float uP; varying vec2 vS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vS = vec2( aX, uP - position.z );');
    sh.fragmentShader = 'uniform sampler2D uN; uniform vec3 uA, uB; uniform float uP, uEnd; varying vec2 vS;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `
        float px = vS.x;
        vec4 n1 = texture2D( uN, vS / 12.0 ), n2 = texture2D( uN, vS / 3.0 ), n3 = texture2D( uN, vS / 1.2 );
        float rag = ( n1.g - 0.5 ) * 0.22 + ( n2.g - 0.5 ) * 0.22;
        float d0 = max( ${d[0]}, uEnd - ( uP - vS.y ) ) + rag, d1 = ${d[1] ?? '9.0'} + rag;
        float e = min( d0, d1 );
        vec3 g = mix( uA, uB, smoothstep( 0.02, -0.1, d1 - 0.02 ) * smoothstep( -0.12, 0.04, d0 ) );
        g *= 0.72 + 0.3 * n2.r + 0.26 * n3.g;
        g = mix( g, g * 1.45 + 0.04, smoothstep( 0.45, 0.9, n3.b ) * step( 0.5, n1.g + n2.r * 0.4 ) );
        g *= 1.0 - 0.4 * smoothstep( -0.2, 0.05, e );
        diffuseColor = vec4( g, smoothstep( 0.08, -0.05, e ) );`);
  };
  mat.customProgramCacheKey = () => `path:${d.join()}`;
  return mat;
}
/** Pas ziemi na ścieżkę; aX trzyma położenie w poprzek, także gdy pas wygina się w zakręty. */
export function pathGeometry(w: number, len: number, front: number, sx = 1, sz = 1) {
  const g = new THREE.PlaneGeometry(w, len, sx, sz).rotateX(-Math.PI / 2).translate(0, 0, front - len / 2);
  const p = g.attributes.position;
  g.setAttribute('aX', new THREE.BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => p.getX(i)), 1));
  return g;
}

// ---------------------------------------------------------------- materiały postaci i przedmiotów
/** Kolor światła na krawędziach (słońce za postacią); ustawia go scena. */
export const RIM = { uRim: { value: new THREE.Color(0xfff0d0) } };
/** fill: ciepłe doświetlenie własnym kolorem, żeby skóra w cieniu i w nocy nie siniała. */
export function rim<T extends THREE.Material>(mat: T, fill = 0): T {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, RIM);
    sh.fragmentShader = 'uniform vec3 uRim;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
      { vec3 vd = normalize( vViewPosition ); float f = 1.0 - max( dot( vd, normalize( normal ) ), 0.0 );
        outgoingLight += uRim * ( 0.25 + 0.75 * diffuseColor.rgb ) * f * f * f * ( 0.55 + 0.45 * normal.y );
        outgoingLight += diffuseColor.rgb * vec3( 1.0, 0.72, 0.5 ) * ${fill.toFixed(2)}; }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `rim:${fill}`;
  return mat;
}

const matcaps = new Map<string, THREE.Texture>();
/** Metal z namalowanych odbić (matcap): błyszczy bez kosztownych świateł. */
export function metal(dark: string, mid: string, light: string) {
  const key = dark + mid + light;
  let t = matcaps.get(key);
  if (!t) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!;
    const l = g.createLinearGradient(20, 0, 70, 128);
    l.addColorStop(0, light); l.addColorStop(0.3, mid); l.addColorStop(0.52, dark); l.addColorStop(0.6, mid); l.addColorStop(0.75, light); l.addColorStop(1, dark);
    g.fillStyle = l; g.fillRect(0, 0, 128, 128);
    for (const [x, y, r, a] of [[42, 34, 34, 1], [92, 92, 26, 0.45]]) {
      const s = g.createRadialGradient(x, y, 0, x, y, r);
      s.addColorStop(0, `rgba(255,255,255,${a})`); s.addColorStop(0.35, `rgba(255,255,255,${a * 0.5})`); s.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = s; g.fillRect(0, 0, 128, 128);
    }
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    matcaps.set(key, t);
  }
  return new THREE.MeshMatcapMaterial({ matcap: t });
}
export const goldMetal = () => metal('#8a4a00', '#ffb81f', '#fff0a8');

/** Woda: fale, odbite niebo i błyski słońca; mgła jak w scenie. */
export function waterMaterial(sc: { uT: { value: number }; uN: { value: THREE.Texture }; uS: { value: number } }, o: { deep: number; sky: number; sun: number; dir: THREE.Vector3; flow?: number; scale?: number }) {
  const m = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), deep: { value: new THREE.Color(o.deep) }, skyC: { value: new THREE.Color(o.sky) }, sunC: { value: new THREE.Color(o.sun) }, sd: { value: o.dir }, flow: { value: o.flow ?? 0.05 } },
    vertexShader: `varying vec3 vW; varying vec2 vUv;
      #include <fog_pars_vertex>
      void main() { vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uN; uniform float uT, uS, flow; uniform vec3 deep, skyC, sunC, sd; varying vec3 vW; varying vec2 vUv;
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float dist = length( cameraPosition - vW ), calm = 1.0 / ( 1.0 + dist * 0.03 ); vec2 p = ( vW.xz - vec2( 0.0, uS ) ) / ${(o.scale ?? 1).toFixed(2)}; float t = uT * flow;
        vec2 a = texture2D( uN, p / 9.0 + vec2( t, t * 0.4 ) ).rg, b = texture2D( uN, p / 3.7 + vec2( -t * 0.6, t ) ).rg;
        vec3 n = normalize( vec3( ( a.x + b.x - 1.0 ) * 0.42 * calm, 1.0, ( a.y + b.y - 1.0 ) * 0.42 * calm ) );
        vec3 v = normalize( cameraPosition - vW ), h = normalize( v + sd );
        float fr = 0.06 + 0.94 * pow( 1.0 - max( dot( n, v ), 0.0 ), 4.0 );
        vec3 c = mix( deep * ( 0.7 + 0.6 * a.x ), skyC, clamp( fr, 0.0, 0.85 ) );
        c += sunC * pow( max( dot( n, h ), 0.0 ), 260.0 ) * 3.0;
        float foam = smoothstep( 0.8, 1.05, a.x * 0.6 + b.y * 0.6 ) * calm;
        c = mix( c, vec3( 0.9, 0.97, 1.0 ), foam * 0.3 );
        gl_FragColor = vec4( c, 0.94 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  Object.assign(m.uniforms, { uT: sc.uT, uN: sc.uN, uS: sc.uS });
  return m;
}
