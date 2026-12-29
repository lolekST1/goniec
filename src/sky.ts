// Niebo i dalekie góry: malowane raz na karcie graficznej do tekstury (chmury, gwiazdy, słońce/księżyc, pasma wzgórz),
// w grze to tylko dwa odczyty na piksel. Kopuła jedzie z kamerą.
import * as THREE from 'three';
import { blit, hdrType, pass, quality } from './gfx.ts';
import { NOISE } from './shade.ts';

export interface SkyLook {
  sky: [number, number]; skyMid: number;       // góra, horyzont (= mgła), pas między nimi
  orb: 'sun' | 'moon'; orbColor: number; orbAt: [number, number];   // azymut (w lewo ujemny) i wysokość w stopniach
  hills: [number, number]; mountains: number;  // bliższe pasma i dalekie góry
  peaks: number;                               // wysokość gór 0..1
  snowy?: boolean;
  clouds: number;                              // pokrycie 0..1
  cloudLight: number; cloudShade: number;
}
const AZ = 160, EL0 = -5, EL1 = 60, R = 235;   // wycinek nieba, który widzi kamera (stopnie)
const rad = Math.PI / 180;

export function orbDir([az, el]: [number, number]) {
  return new THREE.Vector3(Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), -Math.cos(az * rad) * Math.cos(el * rad));
}

const HEAD = `${NOISE}
  uniform vec3 top, mid, low, orbC, h1, h2, h3; uniform vec3 orb; uniform float moon, peaks, snowy, cover;
  const float D = 0.017453293;
  float ridge( float x, float f, float seed ) { float s = 0.0, a = 0.5; for ( int i = 0; i < 6; i ++ ) { s += a * ( 1.0 - abs( 2.0 * pn( vec2( x * f + seed, seed ), 4096.0 ) - 1.0 ) ); f *= 2.03; a *= 0.48; } return s; }
`;
const skyM = () => pass(`${HEAD}
  void main() {
    float az = ( 0.5 - vUv.x ) * ${AZ.toFixed(1)}, el = ${EL0.toFixed(1)} + vUv.y * ${(EL1 - EL0).toFixed(1)};
    vec3 d = vec3( sin( az * D ) * cos( el * D ), sin( el * D ), - cos( az * D ) * cos( el * D ) );
    float e = max( el, 0.0 );
    vec3 c = mix( low, mid, smoothstep( 0.0, 16.0, e ) ); c = mix( c, top, smoothstep( 8.0, 52.0, e ) );
    float s = max( dot( d, orb ), 0.0 ), ang = acos( min( s, 1.0 ) ) / D;
    if ( moon > 0.5 ) {
      vec2 g = vec2( az, el ) * 2.6, id = floor( g ), f = fract( g );
      float r = h21( id + 11.0 ); vec2 o = vec2( h21( id + 3.0 ), h21( id + 5.0 ) ) * 0.7 + 0.15;
      float st = step( 0.62, r ) * smoothstep( 0.13 * ( 0.4 + 0.6 * h21( id + 8.0 ) ), 0.0, length( f - o ) ) * ( 0.5 + 5.0 * pow( h21( id + 2.0 ), 6.0 ) );
      float band = fbm( vec2( az * 0.06 + el * 0.05, el * 0.09 - az * 0.05 ), 4096.0 ), mw = exp( - pow( ( el - 26.0 - az * 0.32 ) / 13.0, 2.0 ) );
      c += vec3( 0.32, 0.3, 0.55 ) * mw * smoothstep( 0.3, 0.75, band ) * 0.35;
      c += mix( vec3( 0.7, 0.8, 1.0 ), vec3( 1.0, 0.85, 0.7 ), h21( id ) ) * st * smoothstep( 2.0, 14.0, el ) * ( 1.0 + mw );
      c += orbC * ( 0.26 * exp( - ang / 5.0 ) + 0.1 * exp( - ang / 18.0 ) );
      vec2 q = vec2( az - atan( orb.x, - orb.z ) / D, el - asin( orb.y ) / D );
      float cr = fbm( q * 0.55 + 20.0, 4096.0 );
      c = mix( c, orbC * ( 0.75 + 0.75 * smoothstep( 0.3, 0.62, cr ) ), smoothstep( 3.5, 3.3, length( q ) ) );
    } else {
      c += orbC * ( 0.55 * exp( - ang / 3.5 ) + 0.28 * exp( - ang / 12.0 ) + 0.16 * exp( - ang / 34.0 ) );
      c = mix( c, orbC * 9.0, smoothstep( 1.9, 1.5, ang ) );
    }
    // Pasma od najdalszego: góry, wzgórza, linia lasu.
    float mask = 0.0, aa = ${((EL1 - EL0) / 896).toFixed(4)} * 1.2;
    float m1 = 1.5 + peaks * ( 3.0 + 13.0 * pow( ridge( az, 0.045, 3.0 ), 1.7 ) ), m2 = 1.6 + 5.2 * ridge( az, 0.035, 17.0 ), m3 = 0.7 + 3.0 * ridge( az, 0.05, 31.0 );
    m3 += 0.45 * abs( fract( az * 2.3 + 0.35 * h21( vec2( floor( az * 2.3 ), 1.0 ) ) ) - 0.5 ) + 0.5 * h21( vec2( floor( az * 2.3 ), 4.0 ) ) * ( 1.0 - 2.0 * abs( fract( az * 2.3 ) - 0.5 ) );
    m2 += 0.25 * h21( vec2( floor( az * 5.0 ), 9.0 ) ) * ( 1.0 - 2.0 * abs( fract( az * 5.0 ) - 0.5 ) );
    float warm = 0.35 * exp( - ang / 20.0 );
    { float k = smoothstep( m1 + aa, m1 - aa, el ), rel = clamp( el / max( m1, 0.1 ), 0.0, 1.0 );
      float rock = fbm( vec2( az * 0.55 + el * 0.5, el * 0.55 ), 4096.0 ), lit = fbm( vec2( az * 0.55 + el * 0.5 + sign( orb.x + 0.001 ) * 0.35, el * 0.55 + 0.3 ), 4096.0 );
      vec3 col = h1 * ( 0.8 + 1.6 * ( rock - lit ) );
      col = mix( col, mix( vec3( 0.95, 0.97, 1.0 ), low, 0.25 ) * ( 0.9 + 1.4 * ( rock - lit ) ), smoothstep( 7.0, 9.5, el + ( rock - 0.5 ) * 7.0 + snowy * 5.0 ) );
      col = mix( low, col, 0.25 + 0.55 * rel ) + orbC * warm * 0.35;
      c = mix( c, col, k * step( 0.01, peaks ) ); mask = max( mask, k * step( 0.01, peaks ) ); }
    { float k = smoothstep( m2 + aa, m2 - aa, el ), rel = clamp( el / m2, 0.0, 1.0 );
      vec3 col = h2 * ( 0.82 + 0.4 * fbm( vec2( az * 0.9, el * 1.8 ), 4096.0 ) ); col = mix( low, col, 0.15 + 0.6 * rel ) + orbC * warm * 0.25;
      c = mix( c, col, k ); mask = max( mask, k ); }
    { float k = smoothstep( m3 + aa, m3 - aa, el ), rel = clamp( el / m3, 0.0, 1.0 );
      vec3 col = h3 * ( 0.75 + 0.5 * fbm( vec2( az * 2.5, el * 4.0 ), 4096.0 ) ); col = mix( low, col, 0.8 * rel ) + orbC * warm * 0.15;
      c = mix( c, col, k ); mask = max( mask, k ); }
    c = mix( low + orbC * ( moon > 0.5 ? 0.0 : 0.16 ) * exp( - ang / 34.0 ), c, smoothstep( -0.8, 0.9, el ) );
    gl_FragColor = vec4( c, mask );
  }`, {});

/** Chmury: r = oświetlenie, a = gęstość; w poziomie bez szwu, więc mogą płynąć. */
const cloudM = () => pass(`${HEAD}
  float dens( vec2 p, float el ) {
    vec2 w = vec2( fbm( p * 0.5 + 40.0, 6.0 ), fbm( p * 0.5 + 9.0, 6.0 ) ) - 0.5;
    float n = fbm( p + w * 1.1, 12.0 ), b = fbm( p * 3.0 + w * 2.0, 36.0 );
    float shelf = 0.13 * sin( el * 0.42 + 6.0 * fbm( vec2( p.x * 0.5, 3.0 ), 6.0 ) );
    return n * 0.78 + b * 0.26 + shelf - ( 0.74 - cover * 0.34 ) - 0.12 * smoothstep( 34.0, 58.0, el ) - 0.2 * smoothstep( 7.0, 2.0, el ); }
  void main() {
    float el = ${EL0.toFixed(1)} + vUv.y * ${(EL1 - EL0).toFixed(1)};
    vec2 p = vec2( vUv.x * 12.0, el / ( 5.0 + el * 0.13 ) + 1.0 );
    float d = dens( p, el ), a = smoothstep( 0.0, 0.13, d );
    float up = dens( p + vec2( 0.05, 0.22 ), el + 1.0 ), up2 = dens( p + vec2( 0.1, 0.55 ), el + 2.5 );
    float lit = clamp( 0.72 + ( d - up ) * 2.6 + ( d - up2 ) * 1.0 - d * 0.7, 0.0, 1.0 );
    float edge = a * ( 1.0 - smoothstep( 0.05, 0.3, d ) );
    gl_FragColor = vec4( lit, edge, 0.0, a );
  }`, {});

export class Sky {
  mesh: THREE.Mesh;
  dir: THREE.Vector3;
  mix = { value: 0 };                          // przejście do drugiego nieba (lot: zachód → noc)
  private rts: THREE.WebGLRenderTarget[] = [];
  private uT = { value: 0 };

  constructor(a: SkyLook, b?: SkyLook) {
    this.dir = orbDir(a.orbAt);
    const A = this.bake(a), B = b ? this.bake(b) : null, c = (x: number) => ({ value: new THREE.Color(x) });
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, defines: B ? { TWO: 1 } : {},
      uniforms: { s1: { value: A.sky }, c1: { value: A.cl }, l1: c(a.cloudLight), d1: c(a.cloudShade), o1: c(a.orbColor), orb: { value: this.dir },
        ...(B && b ? { s2: { value: B.sky }, c2: { value: B.cl }, l2: c(b.cloudLight), d2: c(b.cloudShade), o2: c(b.orbColor), orb2: { value: orbDir(b.orbAt) } } : {}), k: this.mix, t: this.uT },
      vertexShader: 'varying vec2 vUv; varying vec3 vP; void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform sampler2D s1, c1, s2, c2; uniform vec3 l1, d1, o1, orb, l2, d2, o2, orb2; uniform float k, t; varying vec2 vUv; varying vec3 vP;
        float gr( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) - 0.5; }
        vec3 one( sampler2D s, sampler2D c, vec3 li, vec3 sh, vec3 oc, vec3 od ) {
          vec4 a = texture2D( s, vUv ), q = texture2D( c, vUv + vec2( t * 0.0011, 0.0 ) );
          float n = pow( max( dot( normalize( vP ), od ), 0.0 ), 12.0 );
          vec3 cc = mix( sh, li, q.r ) + oc * n * ( 0.25 + 1.3 * q.g );
          return mix( a.rgb, cc, q.a * ( 1.0 - a.a ) * 0.96 ); }
        void main() {
          vec3 c = one( s1, c1, l1, d1, o1, orb );
          #ifdef TWO
            c = mix( c, one( s2, c2, l2, d2, o2, orb2 ), k );
          #endif
          gl_FragColor = vec4( c, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor.rgb += gr( gl_FragCoord.xy ) / 255.0;
        }`,
    });
    // Kula z liniowym uv = azymut i wysokość, dokładnie jak w teksturze.
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(R, 64, 26, (270 - AZ / 2) * rad, AZ * rad, (90 - EL1) * rad, (EL1 - EL0) * rad), mat);
    this.mesh.renderOrder = -20;
    this.mesh.frustumCulled = false;
  }

  private bake(l: SkyLook) {
    const q = quality(), k = q === 2 ? 1 : q === 1 ? 0.75 : 0.5, c = (x: number) => ({ value: new THREE.Color(x) });
    const u = { top: c(l.sky[0]), mid: c(l.skyMid), low: c(l.sky[1]), orbC: c(l.orbColor), h1: c(l.mountains), h2: c(l.hills[0]), h3: c(l.hills[1]), orb: { value: orbDir(l.orbAt) },
      moon: { value: l.orb === 'moon' ? 1 : 0 }, peaks: { value: l.peaks }, snowy: { value: l.snowy ? 1 : 0 }, cover: { value: l.clouds } };
    const draw = (m: THREE.ShaderMaterial, w: number, h: number, type: THREE.TextureDataType) => {
      const rt = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false, wrapS: THREE.RepeatWrapping });
      m.uniforms = u; blit(m, rt); m.dispose(); this.rts.push(rt);
      return rt.texture;
    };
    return { sky: draw(skyM(), 2048 * k, 896 * k, hdrType()), cl: draw(cloudM(), 1536 * k, 640 * k, THREE.UnsignedByteType) };
  }

  update(cam: THREE.Vector3 | null, t: number) { if (cam) this.mesh.position.copy(cam); this.uT.value = t; }
  dispose() { for (const r of this.rts) r.dispose(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}
