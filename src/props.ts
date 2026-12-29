// Rzeczy na trasie, których nie było w grze fitness: pochylony pień, strumień, pniak, jagody, drogowskaz ze wstążką,
// oczy leszego, gąszcz na końcu drogi i ściana zamieci. Reszta (kłoda, głaz, skrzynia) jest w items.ts.
import * as THREE from 'three';
import { Build, lumpy, rng, treeGeometry } from './flora.ts';
import { G, M } from './items.ts';
import { rim, waterMaterial } from './shade.ts';
import type { Scroll } from './shade.ts';
import { cloudTexture, glowTexture } from './tex.ts';
import { T } from './tuning.ts';
import type { Obstacle, Side } from './sim.ts';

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

const P = { branch: branch(), stump: stump(), banks: banks(), berry: berry(), sign: signpost(), pine: treeGeometry('pine', 5, 5) };

const mesh = (g: THREE.BufferGeometry, m: THREE.Material = paint) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
const glow = (color: number, size: number, k = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(k), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
};

let water: THREE.Material | null = null;
/** Bryła przeszkody; z = 0 to jej początek na trasie. */
export function makeObstacle(o: Obstacle, sc: Scroll, sun: THREE.Vector3): THREE.Object3D {
  const g = new THREE.Group();
  switch (o.kind) {
    case 'log': { const m = mesh(G.log, M.paint); m.scale.set(2.55, 1.35, 1.35); m.position.y = 0.36; g.add(m); break; }
    case 'branch': g.add(mesh(P.branch)); break;
    case 'stream': {
      water ??= waterMaterial(sc, { deep: 0x1d5a70, sky: 0xbfe0e6, sun: 0xffe6b0, dir: sun, flow: 0.12, scale: 0.6 });
      const w = new THREE.Mesh(new THREE.PlaneGeometry(26, T.streamW).rotateX(-Math.PI / 2), water);
      w.position.set(0, 0.035, -T.streamW / 2); w.renderOrder = -1;
      const b = mesh(P.banks); b.position.z = -T.streamW / 2;
      g.add(w, b);
      break;
    }
    case 'rock': { const m = mesh(G.rock, M.paint); m.scale.set(1.25, 1.2, 1.1); m.position.y = 0.45; m.rotation.y = o.at % 6; g.add(m); break; }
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
      const o = this.o, k = pull && d < 9 ? Math.min(1, (9 - d) / 7) : 0;   // magnes: lecą do gońca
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
  constructor(scene: THREE.Scene) {
    const r = rng(17), trees = new THREE.InstancedMesh(P.pine, paint, 30), o = new THREE.Object3D();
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

