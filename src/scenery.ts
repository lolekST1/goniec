// Sceneria lokacji: niebo, teren z pagórkami, las, trawa, ozdoby przy drodze, ogniska i pogoda.
// Drzewa, trawa i pogoda przewijają się na karcie graficznej (jeden uniform na klatkę), procesor TV nic tu nie liczy.
import * as THREE from 'three';
import type { Location, TreeKind } from './locations.ts';
import { quality } from './gfx.ts';
import type { Grade } from './gfx.ts';
import { HILLS, NOISE, RIM, patchProps, scroll, terrain, waterMaterial } from './shade.ts';
import type { PropOpts, Scroll } from './shade.ts';
import { Sky } from './sky.ts';
import { DECO_TINT, decoGeometry, leafTexture, rng, treeGeometry, tuftGeometry } from './flora.ts';

export const VIEW = 120;   // długość widocznego odcinka trasy (m); obiekty zawijają się co tyle
const O = 8;               // tyle metrów za postacią zaczyna się odcinek

interface Slot { x: number; s: number; k: number; r: number }

const QUAD = () => new THREE.PlaneGeometry(1, 1);
/** Shader tabliczki na instancjach (płomienie, poświata na trawie): przewijanie jak rekwizyty, bez świateł. */
function flameMaterial(sc: Scroll, ground: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: sc as any, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `uniform float uX, uO, uEdge, uRiver, uT; ${HILLS}
      varying vec2 vUv; varying float vS, vF;
      void main() { vUv = uv; vec3 ip = instanceMatrix[ 3 ].xyz; float sz = mod( ip.z - uX, ${VIEW}.0 ), wz = uO - sz; vS = ip.x * 3.0 + ip.z;
        vec3 w = ( instanceMatrix * vec4( position, 1.0 ) ).xyz; w.z += wz - ip.z; w.y += hgt( ip.x, uX + sz, wz );
        vF = 1.0 - smoothstep( 40.0, 100.0, sz ); gl_Position = projectionMatrix * viewMatrix * vec4( w, 1.0 ); }`,
    fragmentShader: ground
      ? `uniform float uT; varying vec2 vUv; varying float vS, vF;
        void main() { float d = length( vUv - 0.5 ) * 2.0; float f = 0.85 + 0.15 * sin( uT * 11.0 + vS ) * sin( uT * 7.0 + vS * 2.0 );
          gl_FragColor = vec4( vec3( 1.0, 0.36, 0.08 ) * pow( max( 0.0, 1.0 - d ), 2.0 ) * 0.9 * f * vF, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
      : `uniform float uT; varying vec2 vUv; varying float vS, vF; ${NOISE}
        void main() { vec2 p = vec2( vUv.x - 0.5, vUv.y );
          float n = fbm( vec2( p.x * 4.0 + vS, p.y * 2.6 - uT * 1.9 ), 512.0 ), n2 = fbm( vec2( p.x * 8.0 - vS, p.y * 5.0 - uT * 3.1 ), 512.0 );
          p.x += ( n - 0.5 ) * 0.42 * p.y;
          float w = 0.27 * pow( max( 0.0, 1.0 - p.y ), 0.75 ) * smoothstep( -0.06, 0.14, p.y );
          float f = smoothstep( w, w * 0.2, abs( p.x ) + ( n2 - 0.5 ) * 0.16 * ( 0.3 + p.y ) );
          vec3 c = mix( vec3( 1.0, 0.16, 0.02 ), vec3( 1.0, 0.52, 0.08 ), smoothstep( 0.1, 0.6, f ) ); c = mix( c, vec3( 1.0, 0.9, 0.5 ), smoothstep( 0.55, 1.0, f * ( 1.25 - p.y ) ) );
          gl_FragColor = vec4( c * f * 2.6 * vF, 1.0 );
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
  });
}

const WEATHER = { snow: { n: 900, size: 0.085, fall: 1.3, sway: 0.5 }, leaves: { n: 260, size: 0.17, fall: 0.95, sway: 1 }, pollen: { n: 240, size: 0.045, fall: 0.06, sway: 0.6 }, fireflies: { n: 220, size: 0.15, fall: 0, sway: 0.9 } };
const BOX = { x: 46, y: 13, z: 62 };
/** Płatki, liście, pyłki albo świetliki w pudełku przed kamerą; ruch w całości w vertex shaderze. */
export function weather(loc: Pick<Location, 'weather' | 'weatherColors'>, sc: Scroll) {
  const w = WEATHER[loc.weather], r = rng(77), p = new Float32Array(w.n * 3), c = new Float32Array(w.n * 3), q = new Float32Array(w.n * 2), col = new THREE.Color();
  for (let i = 0; i < w.n; i++) {
    p.set([(r() - 0.5) * BOX.x, r() * BOX.y, r() * BOX.z], i * 3); q.set([r() * 6.28, 0.6 + r() * 0.8], i * 2);
    col.setHex(loc.weatherColors[i % loc.weatherColors.length]); c.set([col.r, col.g, col.b], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('q', new THREE.BufferAttribute(q, 2));
  const glow = loc.weather === 'fireflies' || loc.weather === 'pollen';
  const shape = {
    snow: 'a = smoothstep( 0.5, 0.15, length( p ) ) * 0.95; c *= 1.05;',
    pollen: 'a = pow( max( 0.0, 1.0 - 2.0 * length( p ) ), 1.6 ) * 0.9; c *= 1.5;',
    fireflies: 'float d = length( p ) * 2.0; a = ( pow( max( 0.0, 1.0 - d ), 3.0 ) * 0.7 + smoothstep( 0.2, 0.1, d ) ) * vK; c *= 2.6;',
    // Liść obraca się i kładzie na bok: widać go to szeroko, to na sztorc.
    leaves: `float s = sin( vK ), k = cos( vK ); p = vec2( p.x * k - p.y * s, p.x * s + p.y * k ); p.y /= 0.35 + 0.65 * abs( sin( vK * 1.7 + 1.0 ) );
      float l = abs( p.y ) - 0.27 * ( 1.0 - 4.4 * p.x * p.x ) * ( 1.0 - p.x * 0.8 ); a = step( l, 0.0 ); c *= 0.75 + 0.5 * abs( sin( vK * 1.7 + 1.0 ) ); c *= 1.0 - 0.35 * smoothstep( 0.03, 0.0, abs( p.y ) );`,
  }[loc.weather];
  const m = new THREE.ShaderMaterial({
    uniforms: { uX: sc.uX, uT: sc.uT }, vertexColors: true, transparent: true, depthWrite: false, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
    vertexShader: `uniform float uX, uT; attribute vec2 q; varying vec3 vC; varying float vK, vA;
      void main() { vC = color; vec3 p = position; float t = uT * q.y;
        p.y = mod( p.y - t * ${w.fall.toFixed(2)}, ${BOX.y}.0 );
        p.x += ${w.sway.toFixed(2)} * ( sin( t * 0.9 + q.x ) + 0.5 * sin( t * 2.1 + q.x * 3.0 ) ); p.y += ${(w.sway * 0.5).toFixed(2)} * sin( t * 1.1 + q.x * 2.0 );
        float d = mod( p.z - uX, ${BOX.z}.0 ); p.z = ${O}.0 - d;
        vK = ${loc.weather === 'fireflies' ? 'smoothstep( -0.2, 0.9, sin( t * 1.6 + q.x * 5.0 ) )' : 't * 2.2 + q.x'};
        vec4 mv = viewMatrix * vec4( p, 1.0 ); gl_Position = projectionMatrix * mv;
        vA = smoothstep( ${BOX.z}.0, ${BOX.z - 14}.0, d ) * smoothstep( 1.0, 2.6, - mv.z );
        gl_PointSize = min( 60.0, ${(w.size * 1250).toFixed(1)} * ( 0.6 + 0.6 * fract( q.x * 7.0 ) ) / max( 0.5, - mv.z ) ); }`,
    fragmentShader: `varying vec3 vC; varying float vK, vA;
      void main() { vec2 p = gl_PointCoord - 0.5; vec3 c = vC; float a = 0.0; ${shape} a *= vA; if ( a < 0.01 ) discard;
        gl_FragColor = vec4( c, a );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false;
  return pts;
}

export class Scenery {
  group = new THREE.Group();
  sc: Scroll;
  sky: Sky;
  private sun: THREE.DirectionalLight;
  private fill: THREE.DirectionalLight;
  private counts: { m: THREE.InstancedMesh | THREE.Points; n: [number, number, number] }[] = [];
  private q = -1;
  private leaf = leafTexture();
  private loc: Location;

  /** edge: odległość od środka do krawędzi torów (drzewa stoją dalej); glade: wolna polana po prawej (Baba Jaga). */
  constructor(scene: THREE.Scene, loc: Location, edge: number, glade = false) {
    this.loc = loc;
    const sc = this.sc = scroll(O, edge);
    sc.uLake.value = loc.lake ? 1 : 0;
    this.sky = new Sky(loc);
    scene.background = new THREE.Color(loc.sky[1]);
    scene.fog = new THREE.Fog(loc.sky[1], loc.fog[0], loc.fog[1]);
    this.group.add(this.sky.mesh);

    // Światło główne pada od strony słońca na niebie (wyżej niż tarcza, żeby cienie nie były zbyt długie).
    const dir = this.sky.dir, sun = this.sun = new THREE.DirectionalLight(loc.sun.color, loc.sun.intensity);
    sun.position.set(dir.x * 24 - 8, 30, dir.z * 20 - 8);
    sun.target.position.set(0, 0, -8);
    sun.shadow.mapSize.setScalar(quality() === 2 ? 2048 : 1024);
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 24, bottom: -20, near: 5, far: 75 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03; sun.shadow.intensity = loc.orb === 'moon' ? 0.7 : 0.8;
    const fill = this.fill = new THREE.DirectionalLight(loc.hemi[0], loc.fill);
    fill.position.set(4, 5, 10);
    this.group.add(new THREE.HemisphereLight(loc.hemi[0], loc.hemi[1], loc.hemi[2]), sun, sun.target, fill);
    RIM.uRim.value.set(loc.sun.color).multiplyScalar(loc.orb === 'moon' ? 0.9 : 1.1);
    scene.userData.grade = { ...loc.look, sun: loc.orb === 'sun' ? dir : undefined, light: sun } satisfies Grade;

    this.group.add(terrain(sc, { w: 190, d: 132, back: 6, cell: 2, colors: loc.ground }));

    if (loc.lake) {
      const lake = new THREE.Mesh(new THREE.PlaneGeometry(150, 128).rotateX(-Math.PI / 2).translate(0, -0.42, -56), waterMaterial(sc, { deep: 0x2a6a80, sky: loc.sky[1], sun: loc.sun.color, dir: this.sky.dir, flow: 0.05 }));
      lake.renderOrder = -4;
      this.group.add(lake);
    }

    // Las: gęściej przy torze, dalej rzadziej; dwa warianty kształtu na gatunek.
    const detail = [5, 8, 12][quality()];
    const forest = (kind: TreeKind, n: number, seed: number) => {
      const r = rng(seed), slots = Array.from({ length: n }, (_, i): Slot => ({ x: (i % 2 ? -1 : 1) * (edge + (glade && !(i % 2) ? 11 : 2.4) + r() ** 1.7 * 44), s: r() * VIEW, k: 0.8 + r() * 0.75, r: r() * 6.28 }));
      const tint = kind === 'pine' || kind === 'snowpine' ? [0xffffff, 0xe4f0d0, 0xc8dcd0] : loc.crowns;
      this.props(treeGeometry(kind, seed, detail), slots, { len: VIEW, wind: 0.0022, tint: true }, [0.45, 0.75, 1], { tint, leaves: true, shadow: true });
    };
    const thick = loc.dense ?? 1;
    loc.trees.forEach((kind, i) => { forest(kind, Math.round((i === 0 ? 30 : 20) * (kind === 'birch' ? 1 : thick)), 5 + i * 13); forest(kind, Math.round((i === 0 ? 26 : 16) * (kind === 'birch' ? 1 : thick)), 71 + i * 17); });

    // Trawa: krótszy odcinek (gęsto przy kamerze), rośnie też między ścieżką a lasem.
    if (loc.grass.n > 0) {
      const r = rng(3), n = Math.round(5200 * loc.grass.n), len = 40;
      const slots = Array.from({ length: n }, (): Slot => ({ x: (r() < 0.5 ? -1 : 1) * (edge - 0.55 + r() ** 1.5 * 15), s: r() * len, k: 0.7 + r() * 0.75, r: r() * 6.28 }));
      this.props(tuftGeometry(loc.ground[0], loc.grass.tip, loc.grass.h, 9, 4), slots, { len, wind: 0.32, fade: 0.6 }, [0.16, 0.5, 1]);
    }

    // Ozdoby przy drodze.
    loc.deco.forEach((d, i) => {
      const r = rng(31 + i * 7), fire = d === 'fires', n = { fires: 8, snowmounds: 46, ferns: 64, flowers: 80, mushrooms: 34, stones: 36, snowstones: 30, reeds: 74, sheaves: 34, crags: 40 }[d];
      const slots = Array.from({ length: n }, (_, k): Slot => ({
        x: (k % 2 ? -1 : 1) * (edge + (fire ? 2.0 : d === 'crags' ? 2.6 + r() ** 1.4 * 22 : d === 'sheaves' ? 1.6 + r() ** 1.3 * 16 : 0.1 + r() ** 1.6 * (d === 'reeds' ? 5 : 11))), s: fire ? (k / n) * VIEW : r() * VIEW, k: (d === 'mushrooms' ? 1 : 0.8) * (0.75 + r() * 0.7), r: r() * 6.28,
      }));
      this.props(decoGeometry(d, 3 + i), slots, { len: VIEW, wind: d === 'ferns' || d === 'flowers' ? 0.12 : d === 'reeds' ? 0.05 : 0, tint: !!DECO_TINT[d] }, [fire ? 1 : 0.5, fire ? 1 : 0.8, 1], { tint: DECO_TINT[d], shadow: d !== 'flowers' });
      if (!fire) return;
      for (const ground of [true, false]) {   // poświata na trawie i sam płomień
        const g = ground ? QUAD().rotateX(-Math.PI / 2).scale(7, 1, 7).translate(0, 0.12, 0) : QUAD().scale(1.35, 1.7, 1).translate(0, 0.92, 0.05);
        const m = new THREE.InstancedMesh(g, flameMaterial(sc, ground), n);
        this.place(m, slots.map(s => ({ ...s, r: 0, k: 1 })));
        this.group.add(m);
      }
    });

    const w = weather(loc, sc);
    this.group.add(w);
    this.counts.push({ m: w, n: [0.35, 0.7, 1].map(k => Math.round(k * w.geometry.attributes.position.count)) as [number, number, number] });
    scene.add(this.group);
    this.update(0, 0, 0);
  }

  /** Postać stoi twarzą do kamery: mocniejsze światło z przodu, żeby twarz nie była w cieniu. */
  front(on: boolean) { this.fill.intensity = on ? this.loc.fill + 1.1 : this.loc.fill; this.fill.position.set(on ? 1.5 : 4, on ? 3 : 5, 10); }

  private place(m: THREE.InstancedMesh, slots: Slot[]) {
    const o = new THREE.Object3D();
    slots.forEach((s, i) => { o.position.set(s.x, 0, s.s); o.rotation.y = s.r; o.scale.setScalar(s.k); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.frustumCulled = false;   // położenie liczy karta, granice instancji są nieprawdziwe
  }

  /** share: jaka część instancji zostaje na poziomie jakości 0, 1, 2. */
  private props(geo: THREE.BufferGeometry, slots: Slot[], o: PropOpts, share: [number, number, number], x: { tint?: number[]; leaves?: boolean; shadow?: boolean } = {}) {
    const cut = x.leaves ? { map: this.leaf, alphaTest: 0.42, side: THREE.DoubleSide, alphaToCoverage: quality() === 2 } : {};
    const m = new THREE.InstancedMesh(geo, patchProps(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...cut }), this.sc, o), slots.length);
    this.place(m, slots);
    if (x.tint) { const c = new THREE.Color(); slots.forEach((_, i) => m.setColorAt(i, c.setHex(x.tint![(i * 7 + 3) % x.tint!.length]))); }
    m.receiveShadow = true;
    if (x.shadow) { m.castShadow = true; m.customDepthMaterial = patchProps(new THREE.MeshDepthMaterial({ ...cut, alphaToCoverage: false }), this.sc, { ...o, tint: false }); }
    this.counts.push({ m, n: share.map(k => Math.round(k * slots.length)) as [number, number, number] });
    this.group.add(m);
  }

    /** Rozstaj w odległości z: przecinka po otwartej stronie. */
  gap(z: number, left: boolean, right: boolean) { this.sc.uGap.value.set(z, left ? 1 : 0, right ? 1 : 0); }

  /** x: przebyty dystans (przewija las i ziemię), t: czas (wiatr, pogoda); river: rzeka w poprzek drogi (most w Wyprawie). */
  update(_dt: number, x: number, t: number, river = 0) {
    this.sc.uX.value = ((x % VIEW) + VIEW) % VIEW;
    this.sc.uT.value = t; this.sc.uRiver.value = river; this.sc.uS.value = x;
    this.sky.update(null, t);
    if (this.q === quality()) return;
    this.q = quality();
    for (const c of this.counts) if (c.m instanceof THREE.InstancedMesh) c.m.count = c.n[this.q]; else c.m.geometry.setDrawRange(0, c.n[this.q]);
  }

  dispose(scene: THREE.Scene) {
    scene.remove(this.group);
    this.sky.dispose();
    this.sun.dispose();
    this.group.traverse(n => {
      const m = n as THREE.InstancedMesh;
      if (!m.geometry) return;
      m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.customDepthMaterial?.dispose();
      if (m.isInstancedMesh) m.dispose();
    });
  }
}
