// Rzeczy na trasie, których nie było w grze fitness: pochylony pień, strumień, pniak, jagody, drogowskaz ze wstążką,
// oczy leszego, gąszcz na końcu drogi i ściana zamieci. Reszta (kłoda, głaz, skrzynia) jest w items.ts.
import * as THREE from 'three';
import { Build, leafTexture, lumpy, rick, rng, shadeTree, sheaf, treeGeometry } from './flora.ts';
import { G, M } from './items.ts';
import { rim, waterMaterial } from './shade.ts';
import type { Scroll } from './shade.ts';
import { cloudTexture, glowTexture } from './tex.ts';
import { T } from './tuning.ts';
import type { Obstacle, Side, Zone } from './sim.ts';
import type { LocId } from './locations.ts';

const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
const paint = rim(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
const bark = (q: THREE.Vector3, n: THREE.Vector3) => mix(0x3a2415, 0x94643a, 0.5 + 0.5 * Math.sin(Math.atan2(q.z, q.y) * 9 + Math.sin(q.x * 4) * 1.3)).lerp(new THREE.Color(0x6f9c3a), Math.max(0, n.y - 0.5) * 1.8 * (0.4 + 0.6 * Math.sin(q.x * 3 + 1)));

/** Pień oparty w poprzek drogi na wysokości głowy, z mchem i zwisającymi gałęziami: ślizg. */
function branch() {
  const b = new Build(), r = rng(12);
  const trunk = new THREE.CylinderGeometry(0.24, 0.34, 7.4, 14, 16).rotateZ(Math.PI / 2 + 0.05).translate(0, 1.62, 0);
  b.add(trunk, bark);
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.2, 0.3, 1.9, 10).translate(s * 3.3, 0.8, 0.1), bark);
    b.add(lumpy(new THREE.IcosahedronGeometry(0.55, 2), 0.2, s + 3).translate(s * 3.45, 0.2, 0.2), (_, n) => mix(0x55575c, 0x8fae5a, n.y));
  }
  for (let i = 0; i < 22; i++) {   // zwisające, świerkowe kity
    const x = -2.7 + (i / 21) * 5.4 + (r() - 0.5) * 0.2, l = 0.3 + r() * 0.34;
    b.add(new THREE.ConeGeometry(0.17, l, 5).rotateX(Math.PI + (r() - 0.5) * 0.5).translate(x, 1.42 - l / 2, (r() - 0.5) * 0.35), q => mix(0x1b4524, 0x74a848, (q.y - 0.7) * 1.3));
  }
  for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.03, 0.07, 0.8, 6).rotateZ((r() - 0.5) * 1.4).translate(-2.4 + i * 1.2, 2.1, 0), 0x5a3d24);
  return b.geo();
}

function stump() {
  const b = new Build();
  b.add(lumpy(new THREE.CylinderGeometry(0.42, 0.62, 0.95, 14, 4), 0.09, 5, 5).translate(0, 0.45, 0), (q, n) => mix(0x3a2415, 0x8e6038, 0.5 + 0.5 * Math.sin(Math.atan2(q.z, q.x) * 10)).lerp(new THREE.Color(0x7fa040), Math.max(0, 0.35 - q.y) * 1.4 * Math.abs(n.x)));
  b.add(new THREE.RingGeometry(0.001, 0.4, 20, 9).rotateX(-Math.PI / 2).translate(0, 0.945, 0), q => { const d = Math.hypot(q.x, q.z) / 0.4; return mix(0xc08c50, 0xf6dcae, 0.5 + 0.5 * Math.cos(d * 30)); });
  for (let i = 0; i < 5; i++) { const a = i * 1.256 + 0.3; b.add(new THREE.ConeGeometry(0.16, 0.8, 6).rotateX(Math.PI / 2 - 0.25).translate(0, 0.1, 0.62).rotateY(a), 0x5a3b22); }
  return b.geo();
}

function banks() {
  const b = new Build(), r = rng(21);
  for (let i = 0; i < 34; i++) {
    const s = i % 2 ? 1 : -1, x = -7 + (i / 33) * 14, k = 0.16 + r() * 0.2;
    b.add(lumpy(new THREE.IcosahedronGeometry(k, 1), 0.2, i).scale(1.2, 0.6, 1).translate(x, 0.02, s * (T.streamW / 2 + 0.12 + r() * 0.2)), (_, n) => mix(0x54565e, 0xb8b6ae, n.y * 0.8 + 0.2));
  }
  return b.geo();
}

function berry() {
  const b = new Build();
  for (const [x, y, z, s] of [[-0.12, 0, 0.02, 0.15], [0.12, -0.03, 0.05, 0.14], [0.0, 0.15, -0.03, 0.14]]) {
    b.add(new THREE.SphereGeometry(s, 9, 7).translate(x, y, z), (_, n) => mix(0x2a2f8e, 0x7f9cff, n.y * 0.6 + 0.35));
    b.add(new THREE.ConeGeometry(0.045, 0.04, 5).translate(x, y + s, z), 0x1a1c4e);
  }
  for (const s of [-1, 1]) b.add(new THREE.SphereGeometry(0.13, 7, 5).scale(1, 0.25, 0.55).rotateZ(s * 0.5).translate(s * 0.16, 0.26, 0), 0x7fc24a);
  return b.geo();
}

/** Drogowskaz: słup, deska ze strzałką i wielka czerwona wstążka. Zawsze stoi po dobrej stronie. */
function signpost() {
  const wood = (q: THREE.Vector3) => mix(0x5f3f24, 0xc0905a, 0.5 + 0.35 * Math.sin(q.y * 23 + q.x * 3) * Math.sin(q.x * 11));
  const b = new Build();
  b.add(new THREE.CylinderGeometry(0.11, 0.15, 3.4, 8).translate(0, 1.7, 0), wood);
  const s = new THREE.Shape([[-0.5, -0.3], [1.1, -0.3], [1.65, 0], [1.1, 0.3], [-0.5, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)));
  b.add(new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false }).translate(0, 2.55, 0.08), wood);
  b.add(new THREE.ConeGeometry(0.34, 0.4, 4).rotateY(Math.PI / 4).translate(0, 3.55, 0), 0x6a4426);
  const red = (q: THREE.Vector3) => (Math.abs(Math.sin(q.y * 16)) > 0.93 ? new THREE.Color(0xfff2dc) : mix(0xb3201a, 0xff4a36, 0.5 + 0.4 * Math.sin(q.x * 14)));
  b.add(new THREE.TorusGeometry(0.2, 0.1, 8, 16).rotateX(Math.PI / 2).translate(0, 2.0, 0), red);
  for (const k of [-1, 1]) {
    b.add(new THREE.SphereGeometry(0.26, 10, 8).scale(1.25, 0.75, 0.4).rotateZ(k * 0.35).translate(k * 0.34, 2.08, 0.2), red);
    const g = new THREE.PlaneGeometry(0.3, 1.35, 3, 12), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setZ(i, 0.24 + 0.07 * Math.sin(y * 6 + k)); p.setX(i, p.getX(i) + k * (0.2 + (0.675 - y) * 0.16)); }
    g.computeVertexNormals();
    b.add(g.translate(0, 1.3, 0), red);
  }
  return b.geo();
}

const built = (f: (b: Build) => void) => { const b = new Build(); f(b); return b.geo(); };
/** Żerdź na sochach z suszącym się zbożem: ślizg w Złotych Łanach. */
function rail() {
  const b = new Build(), r = rng(8), wood = (q: THREE.Vector3) => mix(0x5f3f24, 0xb58550, 0.5 + 0.4 * Math.sin(q.x * 9 + q.y * 14));
  b.add(new THREE.CylinderGeometry(0.1, 0.12, 7.2, 9, 12).rotateZ(Math.PI / 2).translate(0, 1.78, 0), wood);
  for (const s of [-1, 1]) for (const k of [-1, 1]) b.add(new THREE.CylinderGeometry(0.07, 0.1, 2.3, 7).rotateX(k * 0.3).translate(s * 3.2, 1.05, k * 0.32), wood);
  for (let i = 0; i < 17; i++) {
    const x = -2.75 + i * 0.345, l = 0.62 + r() * 0.12;
    b.add(new THREE.ConeGeometry(0.24, l, 9, 3).translate(x, 1.86 - l / 2, 0), q => mix(0xa87420, 0xffd96a, 0.45 + 0.4 * Math.sin(Math.atan2(q.z, q.x - x) * 9 + q.y * 20)));
    b.add(new THREE.TorusGeometry(0.1, 0.025, 5, 9).rotateX(Math.PI / 2).translate(x, 1.68, 0), 0xb3301f);
  }
  return b.geo();
}
/** Wał z bel słomy przez całą drogę: skok w Złotych Łanach. */
function bale() {
  const b = new Build(), g = new THREE.CylinderGeometry(0.4, 0.4, 5.2, 18, 20).rotateZ(Math.PI / 2);
  b.add(lumpy(g, 0.03, 3, 5), q => mix(0x9c6c1e, 0xffd768, 0.5 + 0.3 * Math.sin(Math.atan2(q.z, q.y) * 22) + 0.2 * Math.sin(q.x * 30)));
  for (const x of [-2, -1, 0, 1, 2]) b.add(new THREE.TorusGeometry(0.415, 0.035, 6, 20).rotateY(Math.PI / 2).translate(x, 0, 0), 0xb3301f);
  return b.geo();
}
/** Deska kładki; z = 0 to jej środek. */
const board = () => built(b => b.add(new THREE.BoxGeometry(1.42, 0.09, 0.36, 6, 1, 1), q => mix(0x6a4526, 0xd0a066, 0.5 + 0.25 * Math.sin(q.x * 17) + 0.25 * Math.sin(q.z * 30 + q.x * 3))));

/** Kapliczka przy drodze: słup, daszek z gontu, wnęka ze świecą i miska dla domowika. */
function shrine() {
  const wood = (q: THREE.Vector3) => mix(0x5f3f24, 0xc0905a, 0.5 + 0.3 * Math.sin(q.y * 19) + 0.2 * Math.sin(q.x * 23 + q.z * 9));
  return built(b => {
    b.add(new THREE.CylinderGeometry(0.15, 0.2, 1.3, 9).translate(0, 0.65, 0), wood);
    b.add(new THREE.BoxGeometry(0.95, 0.1, 0.8).translate(0, 1.32, 0.05), wood);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.09, 0.85, 0.6).translate(s * 0.4, 1.78, -0.03), wood);
    b.add(new THREE.BoxGeometry(0.8, 0.85, 0.06).translate(0, 1.78, -0.3), 0x7a2a1c);
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.86, 0.07, 1.05, 5, 1, 5).rotateZ(-s * 0.72).translate(s * 0.3, 2.42, 0), q => mix(0x5a3524, 0xa06a48, 0.5 + 0.5 * Math.sin(q.x * 34) * Math.sin(q.z * 9)));
    b.add(new THREE.ConeGeometry(0.07, 0.36, 6).translate(0, 2.86, 0), 0x5a3524);
    b.add(new THREE.LatheGeometry([[0, 0.02], [0.12, 0.02], [0.24, 0.13], [0.25, 0.16], [0.2, 0.13], [0, 0.07]].map(([x, y]) => new THREE.Vector2(x, y)), 16).translate(0.05, 1.37, 0.25), 0xb5713a);
    for (let i = 0; i < 6; i++) b.add(new THREE.SphereGeometry(0.055, 7, 5).translate(0.05 + Math.cos(i) * 0.1, 1.5, 0.25 + Math.sin(i) * 0.1), 0x5a6fe0);
    b.add(new THREE.CylinderGeometry(0.04, 0.045, 0.22, 7).translate(-0.24, 1.48, 0.1), 0xfff2d4);
    for (let i = 0; i < 9; i++) b.add(new THREE.SphereGeometry(0.06, 6, 5).translate(-0.42 + i * 0.105, 1.27 + 0.03 * Math.sin(i * 2), 0.47), [0xff6a5a, 0xffd83a, 0xffffff][i % 3]);
  });
}
let leafM: THREE.Material | null = null;
const leafMat = () => (leafM ??= new THREE.MeshLambertMaterial({ vertexColors: true, map: leafTexture(), alphaTest: 0.42, side: THREE.DoubleSide }));
const shadeGeo = new Map<string, [THREE.BufferGeometry, THREE.BufferGeometry]>();
/** Dwie lipy: nad bliższym i nad środkowym torem. W górach mają już złote liście. */
function shadeTrees(loc: LocId) {
  const c = loc === 'kamieniec' ? 0xd99a2c : 0x7fae3c, key = String(c);
  let g = shadeGeo.get(key);
  if (!g) { g = [shadeTree(23, T.laneW - 3.9, c), shadeTree(31, -3.9, c)]; shadeGeo.set(key, g); }
  return g;
}

const P = { shrine: shrine(), rail: rail(), bale: bale(), stack: built(b => rick(b, 0.62)), bigStack: built(b => rick(b, 1.35)), sheaf: built(b => { sheaf(b, -0.2, 0, 1.05); sheaf(b, 0.24, 0.1, 0.95, 0.08); }), board: board(), snowpine: treeGeometry('snowpine', 5, 5), branch: branch(), stump: stump(), banks: banks(), berry: berry(), sign: signpost(), pine: treeGeometry('pine', 5, 5) };

const mesh = (g: THREE.BufferGeometry, m: THREE.Material = paint) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
const glow = (color: number, size: number, k = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
};

let water: THREE.Material | null = null;
const flowing = (sc: Scroll, sun: THREE.Vector3) => (water ??= waterMaterial(sc, { deep: 0x1d5a70, sky: 0xbfe0e6, sun: 0xffe6b0, dir: sun, flow: 0.12, scale: 0.6 }));
/** Nowa sceneria = nowe uniformy, więc woda musi powstać od nowa. */
export function dropWater() { water?.dispose(); water = null; }

export function makeObstacle(o: Obstacle, sc: Scroll, sun: THREE.Vector3, loc: LocId): THREE.Object3D {
  const g = new THREE.Group(), field = loc === 'lany';
  if (field && (o.kind === 'log' || o.kind === 'branch' || o.kind === 'rock' || o.kind === 'stump')) {
    const m = mesh(o.kind === 'log' ? P.bale : o.kind === 'branch' ? P.rail : o.kind === 'rock' ? P.stack : P.sheaf);
    if (o.kind === 'log') m.position.y = 0.36; else if (o.kind !== 'branch') m.rotation.y = o.at % 6;
    g.add(m);
    g.position.x = o.lane * T.laneW;
    return g;
  }
  switch (o.kind) {
    case 'log': { const m = mesh(G.log, M.paint); m.scale.set(2.55, 1.35, 1.35); m.position.y = 0.36; g.add(m); break; }
    case 'branch': g.add(mesh(P.branch)); break;
    case 'stream': {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(26, T.streamW).rotateX(-Math.PI / 2), flowing(sc, sun));
      w.position.set(0, 0.035, -T.streamW / 2); w.renderOrder = -1;
      const b = mesh(P.banks); b.position.z = -T.streamW / 2;
      g.add(w, b);
      break;
    }
    case 'rock': { const m = mesh(G.rock, M.paint); m.scale.set(1.25, 1.2, 1.1); m.position.y = 0.45; m.rotation.y = o.at % 6; g.add(m); break; }
    case 'roller': { const m = mesh(G.rock, M.paint); m.scale.setScalar(1.55); m.position.y = 0.72; g.add(m); g.userData.roll = m; break; }
    case 'stump': { const m = mesh(P.stump); m.rotation.y = o.at % 6; g.add(m); break; }
    case 'chest': {
      const lid = new THREE.Group(), box = new THREE.Group(), shine = glow(0xffb030, 2.2, 0.8);
      lid.position.set(0, 0.5, -0.3);
      lid.add(mesh(G.lid, M.paint), mesh(G.lidMetal, M.gold));
      box.add(mesh(G.chest, M.paint), mesh(G.chestMetal, M.gold), lid);
      box.rotation.y = Math.PI;
      shine.position.y = 0.6;
      g.add(box, shine);
      g.userData = { lid, shine };
      break;
    }
  }
  g.position.x = o.lane * T.laneW;
  return g;
}

const shadeTex: (THREE.Texture | null)[] = [null, null];
/** Plama z miękkim brzegiem; leafy: cień korony, postrzępiony i z plamkami słońca. */
function shadeTexture(leafy = false) {
  const k = leafy ? 1 : 0;
  if (shadeTex[k]) return shadeTex[k]!;
  const c = document.createElement('canvas'); c.width = 128; c.height = 512;
  const g = c.getContext('2d')!;
  // Rysowane kołami, nie rozmyciem: Safari nie zna filtra na canvasie.
  const dot = (x: number, y: number, q: number, a: number) => { const l = g.createRadialGradient(x, y, q * 0.45, x, y, q); l.addColorStop(0, `rgba(255,255,255,${a})`); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(x - q, y - q, q * 2, q * 2); };
  const r = rng(77);
  for (let y = 40; y <= 472; y += 12) for (const x of [44, 64, 84]) dot(x, y, 34, 0.5);
  if (leafy) {
    for (let i = 0; i < 70; i++) { const y = 26 + r() * 460, s = r() < 0.5 ? -1 : 1; dot(64 + s * (36 + r() * 16), y, 7 + r() * 9, 0.75); }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 46; i++) dot(26 + r() * 76, 24 + r() * 464, 3 + r() * 5, 0.55);
  }
  return (shadeTex[k] = new THREE.CanvasTexture(c));
}

/** Strefa ducha: rozlana woda z kładkami albo rozpalona droga z cieniami. z = 0 to jej początek. */
export class ZoneView {
  group = new THREE.Group();
  private z: Zone;
  private boards: THREE.InstancedMesh | null = null; private spots: { x: number; at: number }[] = [];
  private glare: THREE.Mesh | null = null; private ghost: THREE.Sprite[] = [];
  private o = new THREE.Object3D(); private own: { dispose(): void }[] = [];
  private shake: THREE.Object3D | null = null;
  constructor(z: Zone, sc: Scroll, sun: THREE.Vector3, loc: LocId) {
    this.z = z;
    if (z.kind === 'house') {
      const p = z.pads[0], s = mesh(P.shrine), end = -(z.len - 1.2);
      s.position.set(p.lane * 2.95, 0, end); s.rotation.y = -p.lane * 0.55;
      const candle = glow(0xffc060, 2.6, 0.9); candle.position.set(p.lane * 2.85, 1.75, end + 0.5);
      const g = new THREE.PlaneGeometry(1.9, p.b - p.a + 5).rotateX(-Math.PI / 2), m = new THREE.MeshBasicMaterial({ color: 0xffc85a, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, map: shadeTexture() });
      const mat = new THREE.Mesh(g, m); mat.position.set(p.lane * T.laneW, 0.045, end + 0.6); mat.renderOrder = 1;   // światło świecy na drodze: tędy
      this.group.add(s, candle, mat);
      this.own.push(g, m);
      // Domowika nie rysujemy: widać tylko dwa bursztynowe oczka przy sakwie.
      this.shake = new THREE.Group();
      const halo = glow(0xffa040, 1.1, 0.5), e1 = glow(0xffd25a, 0.19, 2.2), e2 = glow(0xffd25a, 0.19, 2.2);
      e1.position.set(-0.09, 0, 0.05); e2.position.set(0.09, 0, 0.05);
      this.shake.add(halo, e1, e2);
      this.group.add(this.shake);
      return;
    }
    if (z.kind === 'flood') {
      const g = new THREE.PlaneGeometry(26, z.len + 1.4).rotateX(-Math.PI / 2), w = new THREE.Mesh(g, flowing(sc, sun));
      w.position.set(0, 0.05, -z.len / 2); w.renderOrder = -1;
      for (const p of z.pads) for (let a = p.a + 0.2; a < p.b; a += 0.43) this.spots.push({ x: p.lane * T.laneW, at: a });
      this.boards = new THREE.InstancedMesh(P.board, paint, this.spots.length);
      this.boards.frustumCulled = false; this.boards.castShadow = this.boards.receiveShadow = true;
      this.group.add(w, this.boards);
      this.own.push(g, this.boards);
      const lamp = glow(0x5fe0d0, 7, 0.35); lamp.position.set(4.6, 1, -z.len * 0.5);   // wodnika też nie rysujemy: poświata pod wodą
      this.group.add(lamp);
    } else {
      const g = new THREE.PlaneGeometry(5.6, z.len + 3).rotateX(-Math.PI / 2), m = new THREE.MeshBasicMaterial({ color: 0xffa83a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, map: shadeTexture() });
      this.glare = new THREE.Mesh(g, m);
      this.glare.position.set(0, 0.04, -z.len / 2); this.glare.renderOrder = 1;
      this.group.add(this.glare);
      this.own.push(g, m);
      for (const p of z.pads) {
        const sg = new THREE.PlaneGeometry(2.5, p.b - p.a + 0.9).rotateX(-Math.PI / 2), sm = new THREE.MeshBasicMaterial({ color: 0x0c1c3c, transparent: true, opacity: 0.8, depthWrite: false, map: shadeTexture(true) });
        const s = new THREE.Mesh(sg, sm);
        s.position.set(p.lane * T.laneW, 0.05, -((p.a + p.b) / 2 - z.at)); s.renderOrder = 2;
        this.group.add(s);
        this.own.push(sg, sm);
      }
      // Cień rzucają lipy pochylone nad drogą, po jednej co kilka metrów każdego cienia.
      const [near, over] = shadeTrees(loc), put: [THREE.BufferGeometry, number, number, number][] = [];
      z.pads.forEach((p, i) => {
        const n = Math.max(1, Math.round((p.b - p.a) / 4.4));
        for (let k = 0; k < n; k++) put.push([p.lane ? near : over, p.lane || (i % 4 < 2 ? 1 : -1), p.a - z.at + (k + 0.5) * (p.b - p.a) / n, 0.94 + ((i * 3 + k) % 4) * 0.05]);
      });
      for (const geo of [near, over]) {
        const list = put.filter(q => q[0] === geo), im = new THREE.InstancedMesh(geo, leafMat(), list.length), o = this.o;
        list.forEach(([, side, at, k], i) => { o.position.set(side * 3.9, 0, -at); o.rotation.set(0, side > 0 ? 0 : Math.PI, 0); o.scale.set(1, k, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
        im.frustumCulled = false;
        this.group.add(im); this.own.push(im);
      }
      this.ghost = [0, 1, 2, 3].map(i => { const s = glow(0xfff6dc, 2.6 - i * 0.35, 0.9 - i * 0.12); this.group.add(s); return s; });   // południca: wir światła na miedzy
    }
  }
  update(x: number, t: number, lat = 0) {
    this.group.position.z = -(this.z.at - x);
    if (this.shake) {   // siedzi gońcowi na plecach, dopóki nie dostanie miski
      this.shake.visible = !this.z.done && x > this.z.at - 6;
      this.shake.position.set(lat + Math.sin(t * 11) * 0.05, 1.28 + Math.abs(Math.sin(t * 9)) * 0.08, 0.42 - this.group.position.z);
    }
    if (this.boards) {
      this.spots.forEach((s, i) => {
        const gone = x - s.at - 0.5, o = this.o;   // deski toną jedna po drugiej, gdy goniec je minie
        o.position.set(s.x, 0.13 + Math.sin(t * 2.4 + s.at * 0.9) * 0.025 - Math.max(0, gone) ** 1.5 * 0.12, -(s.at - this.z.at));
        o.rotation.set(Math.max(0, gone) * 0.12, Math.sin(i * 7.3) * 0.06, 0);
        o.updateMatrix(); this.boards!.setMatrixAt(i, o.matrix);
      });
      this.boards.instanceMatrix.needsUpdate = true;
    }
    if (this.glare) (this.glare.material as THREE.MeshBasicMaterial).opacity = this.z.done ? 0.1 : 0.36 + 0.08 * Math.sin(t * 5);
    this.ghost.forEach((s, i) => s.position.set(4.4 + Math.sin(t * 3 + i * 1.3) * 0.5, 0.7 + i * 0.75, -this.z.len * (0.5 + 0.35 * Math.sin(t * 0.8)) + Math.cos(t * 3 + i * 1.3) * 0.5));
  }
  dispose() { for (const d of this.own) d.dispose(); }
}

/** Jagody: jedno rysowanie na wszystkie. */
export class Berries {
  mesh = new THREE.InstancedMesh(P.berry, rim(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.25), 90);
  private o = new THREE.Object3D();
  constructor() { this.mesh.frustumCulled = false; this.mesh.castShadow = true; }
  update(list: { at: number; lane: number; y: number; got: boolean }[], x: number, t: number, pull: THREE.Vector3 | null) {
    let n = 0;
    for (const b of list) {
      const d = b.at - x;
      if (b.got || d > 70 || n >= 90) continue;
      const o = this.o, k = pull && d < 9 && d > -0.8 ? Math.min(1, (9 - d) / 7) : 0;   // magnes: lecą do gońca, ale nie te, które już minął
      o.position.set(b.lane * T.laneW, b.y + Math.sin(t * 4 + b.at) * 0.06, -d);
      if (k > 0) o.position.lerp(pull!, k * k);
      o.rotation.y = t * 2.2 + b.at;
      o.scale.setScalar(1.25 * Math.min(1, (70 - d) / 8));
      o.updateMatrix();
      this.mesh.setMatrixAt(n++, o.matrix);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Rozstaj: gąszcz na wprost, drogowskaz po dobrej stronie, a po złej oczy leszego. z = 0 to środek skrzyżowania. */
export class Fork {
  group = new THREE.Group();
  private sign = mesh(P.sign);
  private lamp = glow(0xffa060, 4, 0.3);
  private leszy = new THREE.Group();
  private eyes: THREE.Sprite[];
  private trees: THREE.InstancedMesh;
  constructor(scene: THREE.Scene) {
    const r = rng(17), trees = this.trees = new THREE.InstancedMesh(P.pine, paint, 30), o = new THREE.Object3D();
    for (let i = 0; i < 30; i++) {
      const back = Math.floor(i / 10);
      o.position.set(-9 + (i % 10) * 2 + (r() - 0.5) * 0.9 + back * 0.6, 0, -5.4 - back * 2.2 - r() * 0.9);
      o.scale.setScalar(0.85 + r() * 0.55); o.rotation.y = r() * 6;
      o.updateMatrix(); trees.setMatrixAt(i, o.matrix);
    }
    trees.castShadow = trees.receiveShadow = true; trees.frustumCulled = false;
    const log = mesh(G.log, M.paint); log.scale.set(3, 1.7, 1.7); log.position.set(0.2, 0.45, -3.6); log.rotation.y = 0.12;
    const rock = mesh(G.rock, M.paint); rock.scale.setScalar(1.7); rock.position.set(-2.1, 0.5, -3.9);
    this.lamp.position.set(0, 2.3, 0.6);
    this.sign.add(this.lamp);
    // Leszy: nie rysujemy go (tak jak w Ostoi), widać tylko oczy i zieloną poświatę między drzewami.
    const fog = glow(0x4dff6a, 9, 0.22); fog.position.set(0, 2.4, -0.6);
    this.eyes = [-0.42, 0.42].map(x => { const e = glow(0xb6ff5a, 1.0, 2.6); e.position.set(x, 3.0, 0); return e; });
    this.leszy.add(fog, ...this.eyes);
    this.group.add(trees, log, rock, this.sign, this.leszy);
    scene.add(this.group);
  }
  /** Gąszcz na wprost pasuje do krainy: świerki, ośnieżone świerki albo kopki siana. */
  dress(loc: LocId) { this.trees.geometry = loc === 'lany' ? P.bigStack : loc === 'kamieniec' ? P.snowpine : P.pine; }
  set(good: Side, tricky: boolean) {
    this.sign.position.set(good * 3.5, 0, -2.5);
    this.sign.scale.set(good * 1.3, 1.3, 1.3);   // strzałka w dobrą stronę
    this.leszy.visible = tricky;
    this.leszy.position.set(-good * 4.2, 0, -3.6);
  }
  update(z: number, t: number) {
    this.group.position.z = z;
    this.sign.rotation.z = Math.sin(t * 2.6) * 0.03;
    const blink = t % 2.7 < 0.13 ? 0.08 : 1;
    for (const e of this.eyes) e.scale.set(1, 0.8 * blink, 1);
    this.leszy.position.y = Math.sin(t * 1.3) * 0.25;
  }
}

/** Osada na mecie: brama z nazwą, palisada, chaty, ogniska i słupy światła, które widać z daleka. z = 0 to brama. */
export class Gate {
  group = new THREE.Group();
  private fires: THREE.Sprite[] = []; private beams: THREE.Sprite[]; private name: THREE.CanvasTexture; private g: CanvasRenderingContext2D;
  constructor(scene: THREE.Scene) {
    const wood = (q: THREE.Vector3) => mix(0x5a3a20, 0xb98650, 0.5 + 0.3 * Math.sin(q.y * 5 + q.x * 9) + 0.2 * Math.sin(q.z * 21 + q.y * 2));
    const straw = (q: THREE.Vector3) => mix(0x9c6c26, 0xf0c566, 0.5 + 0.3 * Math.sin(q.x * 19 + q.z * 7) + 0.2 * Math.sin(q.y * 26));
    const red = (q: THREE.Vector3) => (Math.abs(Math.sin(q.y * 7)) > 0.9 || Math.abs(Math.sin(q.x * 9 + 0.6)) > 0.97 ? new THREE.Color(0xfff2dc) : new THREE.Color(0xb8281c));
    const roof = (b: Build, w: number, d: number, h: number, x: number, y: number, z: number) => {
      const s = new THREE.Shape([[-d, 0], [0, h], [d, 0], [d - 0.22, -0.1], [0, h - 0.26], [-d + 0.22, -0.1]].map(([a, c]) => new THREE.Vector2(a, c)));
      b.add(new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false, steps: 6 }).rotateY(Math.PI / 2).translate(x - w / 2, y, z), straw);
    };
    this.group.add(mesh(built(b => {
      for (const s of [-1, 1]) {
        for (const z of [-0.7, 0.7]) b.add(new THREE.CylinderGeometry(0.24, 0.3, 5.2, 12, 8).translate(s * 3.15, 2.6, z), wood);
        for (const y of [1.5, 3.1]) b.add(new THREE.CylinderGeometry(0.11, 0.11, 1.7, 7).rotateX(Math.PI / 2).translate(s * 3.15, y, 0), wood);
        b.add(new THREE.PlaneGeometry(0.95, 2.7, 6, 10).translate(s * 3.15, 2.7, 1.04), red);                      // haftowane chorągwie
        b.add(new THREE.ConeGeometry(0.475, 0.5, 2, 1, true).rotateX(Math.PI).scale(1, 1, 0.02).translate(s * 3.15, 1.1, 1.04), 0xb8281c);
        for (let i = 0; i < 17; i++) {                                                                             // palisada
          const x = s * (3.8 + i * 0.44), h = 2.5 + 0.22 * Math.sin(i * 2.7);
          b.add(new THREE.CylinderGeometry(0.2, 0.22, h, 8, 3).translate(x, h / 2, -0.1 - i * 0.06), wood);
          b.add(new THREE.ConeGeometry(0.2, 0.45, 8).translate(x, h + 0.22, -0.1 - i * 0.06), wood);
        }
        // Chata za palisadą: zrąb, strzecha, okno z ciepłym światłem.
        for (let i = 0; i < 6; i++) b.add(new THREE.CylinderGeometry(0.22, 0.22, 4.6, 9, 5).rotateZ(Math.PI / 2).translate(s * 6.6, 0.3 + i * 0.4, -4.6), wood);
        b.add(new THREE.BoxGeometry(4.2, 2.5, 3).translate(s * 6.6, 1.25, -6.2), 0x5a3a20);
        roof(b, 5.6, 2.6, 2.5, s * 6.6, 2.5, -6.2);
      }
      for (const y of [4.3, 5.2]) b.add(new THREE.CylinderGeometry(0.2, 0.2, 7.6, 10, 12).rotateZ(Math.PI / 2).translate(0, y, 0.55), wood);
      roof(b, 8.4, 1.75, 1.25, 0, 5.35, 0);
    })));
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.3, 0.5) });
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), lit); w.position.set(s * 6.2, 1.5, -4.36); this.group.add(w); }
    // Tablica z nazwą osady.
    const c = document.createElement('canvas'); c.width = 1024; c.height = 176;
    this.g = c.getContext('2d')!;
    this.name = new THREE.CanvasTexture(c); this.name.colorSpace = THREE.SRGBColorSpace; this.name.anisotropy = 4;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(5.7, 0.98), new THREE.MeshBasicMaterial({ map: this.name }));
    board.position.set(0, 4.75, 0.8);
    this.group.add(board);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const f = glow([0xff5a1a, 0xffa030, 0xffe08a][i], 1.7 - i * 0.45, 1.5); f.position.set(s * 4.1, 1.5 + i * 0.12, 1.7); this.group.add(f); this.fires.push(f); }
    this.group.add(mesh(built(b => { for (const s of [-1, 1]) { b.add(new THREE.CylinderGeometry(0.34, 0.2, 0.4, 10).translate(s * 4.1, 1.2, 1.7), 0x3a3230); for (let k = 0; k < 3; k++) b.add(new THREE.CylinderGeometry(0.04, 0.05, 1.3, 6).rotateX(0.3).translate(0, 0.6, 0.28).rotateY(k * 2.1).translate(s * 4.1, 0, 1.7), 0x4a3422); } })));
    this.beams = [-1, 1].map(s => { const m = glow(0xffc860, 1, 0.8); m.material.fog = false; m.scale.set(3.2, 30, 1); m.position.set(s * 4.1, 12, 0.5); this.group.add(m); return m; });
    this.group.visible = false;
    scene.add(this.group);
  }
  /** Nazwa na tablicy. */
  title(text: string) {
    const g = this.g, wood = g.createLinearGradient(0, 0, 0, 176);
    wood.addColorStop(0, '#f8ecce'); wood.addColorStop(1, '#e2c993');
    g.fillStyle = wood; g.fillRect(0, 0, 1024, 176);
    g.strokeStyle = '#ad3a27'; g.lineWidth = 14; g.strokeRect(7, 7, 1010, 162);
    g.fillStyle = '#7a2415'; g.textAlign = 'center'; g.textBaseline = 'middle';
    let size = 128;
    do g.font = `700 ${size}px "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif`; while (g.measureText(text).width > 920 && (size -= 6) > 40);
    g.fillText(text, 512, 94);
    this.name.needsUpdate = true;
  }
  update(z: number, t: number) {
    this.group.position.z = z;
    this.fires.forEach((f, i) => { f.position.y = 1.5 + (i % 3) * 0.14 + Math.sin(t * 9 + i * 2) * 0.05; f.scale.setScalar((1.7 - (i % 3) * 0.45) * (0.9 + 0.14 * Math.sin(t * 13 + i * 3))); });
    const far = Math.max(0, Math.min(1, (-z - 8) / 40));   // z bliska słupy światła gasną, żeby nie zasłaniały bramy
    this.beams.forEach((b, i) => { b.material.opacity = far * (0.75 + 0.15 * Math.sin(t * 3 + i)); });
  }
}

/** Zamieć: kłęby śniegu. W menu stoi ścianą za gońcem, w biegu wpełza od tyłu po bokach kadru, im jest bliżej. */
export class Storm {
  private puffs: { s: THREE.Sprite; a: number; r: number; k: number }[] = [];
  constructor(scene: THREE.Scene) {
    const r = rng(41);
    for (let i = 0; i < 46; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTexture(), color: mix(0x9fb6d6, 0xffffff, r() ** 1.5), transparent: true, depthWrite: false, fog: false, opacity: 0.9 }));
      s.renderOrder = 12;
      scene.add(s);
      this.puffs.push({ s, a: r() * 6.28, r: r(), k: r() });
    }
  }
  menu(t: number) {
    this.puffs.forEach((p, i) => {
      const row = i % 3, x = ((i / 46) * 2 - 1) * 26;
      p.s.visible = true; p.s.material.depthTest = true;
      p.s.material.opacity = 0.92;
      p.s.position.set(x + Math.sin(t * 0.5 + p.a) * 2, 1 + row * 4.2 + p.r * 3 + Math.sin(t * 0.8 + p.a) * 0.8, -20 - row * 2 + Math.cos(t * 0.6 + p.a) * 1.5);
      p.s.scale.set(15 + p.k * 7, 9 + p.k * 4, 1);
    });
  }
  /** near: 0 = daleko, 1 = zima dogoniła. wide: połowa szerokości kadru przy gońcu. */
  run(t: number, near: number, cam: THREE.Vector3, wide: number) {
    this.puffs.forEach((p, i) => {
      p.s.visible = near > 0.12 && i < 30;
      if (!p.s.visible) return;
      p.s.material.depthTest = false;   // przy ziemi sprite'y miałyby ucięty dół
      const side = i % 2 ? 1 : -1, sweep = (t * (0.5 + p.k * 0.5) + p.r) % 1;   // od kamery w głąb kadru
      const out = wide * (1.9 - near * 1.15) + p.k * 0.9;
      p.s.position.set(cam.x + side * out + Math.sin(t + p.a) * 0.3, 0.3 + p.r * 4.4, cam.z - 1.6 - sweep * (2 + near * 5));
      p.s.scale.setScalar(1.6 + p.k * 1.6 + near * 1.6);
      p.s.material.opacity = Math.min(0.85, near * 1.1) * Math.sin(sweep * Math.PI);
    });
  }
}

