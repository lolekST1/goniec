// Widok 3D: goniec stoi w środku świata, a las, droga i przeszkody jadą na niego. Tylko rysuje stan z sim.ts.
// Zakręt: kamera i goniec obracają się o 45°, w połowie świat za rogiem podmienia się na nowy odcinek i obrót kończy się na wprost.
import * as THREE from 'three';
import { T } from './tuning.ts';
import { Run } from './sim.ts';
import type { Ev, Obstacle, Zone } from './sim.ts';
import type { Route } from './routes.ts';
import { ROUTES } from './routes.ts';
import { Avatar } from './avatar.ts';
import { DEFAULT_LOOK } from './look.ts';
import type { Look, SuitId } from './types.ts';
import { Scenery, VIEW, weather } from './scenery.ts';
import { locById } from './locations.ts';
import { Fx, GOLD } from './fx.ts';
import { initGfx, present } from './gfx.ts';
import { pathGeometry, pathMaterial } from './shade.ts';
import { Berries, Fork, Gate, Storm, ZoneView, dropWater, makeObstacle } from './props.ts';

export interface Hero { id: string; name: string; color: string; look: Partial<Look> }
export const HEROES: Hero[] = [
  { id: 'dziewczynka', name: 'Miłka', color: '#c23a2e', look: { hair: 'braid', hairColor: 0xb8562a, head: 'wreath', outfit: 'dress' } },
  { id: 'chlopiec', name: 'Wit', color: '#3d7690', look: { hair: 'short', hairColor: 0xe8c878, head: 'cap' } },
  { id: 'kobieta', name: 'Dobrawa', color: '#7a4a9a', look: { hair: 'long', hairColor: 0x5a3a1e, head: 'band', outfit: 'dress' } },
  { id: 'biegacz', name: 'Mirko', color: '#4d7a35', look: { hair: 'short', hairColor: 0x2a1a10, beard: true } },
];

const HALF = 2.45, SIDE_LEN = 60;
const ease = (u: number) => u * u * (3 - 2 * u);

export class World {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, 0.5, 0.1, 260);
  fx: Fx;
  private r: THREE.WebGLRenderer;
  private loc = locById('glusza');
  private scenery!: Scenery;
  private pathX = { value: 0 }; private pathEnd = { value: -1e4 };
  private sides!: Record<'-1' | '1', THREE.Mesh>; private path!: THREE.Mesh;
  private gate: Gate; private crowd: { a: Avatar; phase: number }[] = []; private feastT = 0; private bang = 0;
  private fork: Fork; private berries = new Berries(); private storm: Storm;
  private snow!: THREE.Points; private zones = new Map<Zone, ZoneView>();
  private holder = new THREE.Group(); private avatar!: Avatar;
  private obs = new Map<Obstacle, THREE.Object3D>();
  private t = 0; private tilt = 0; private lean = 0; private stepT = 0; private wide = 2;
  private at = new THREE.Vector3(); private look = new THREE.Vector3(); private hand = new THREE.Vector3();
  onStep: () => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.r.setPixelRatio(1);
    this.resize();
    initGfx(this.r);
    this.fx = new Fx(this.scene);
    this.fork = new Fork(this.scene);
    this.gate = new Gate(this.scene);
    this.storm = new Storm(this.scene);
    this.setRoute(ROUTES[0]);
    this.scene.add(this.berries.mesh, this.holder);
    addEventListener('resize', () => this.resize());
  }

  /** Podmienia krajobraz: niebo, teren, las, drogę i pogodę. */
  setRoute(route: Route) {
    if (this.scenery) {
      if (this.loc.id === route.loc) return;
      this.reset();
      this.scenery.dispose(this.scene);
      for (const m of [this.path, this.sides['1'], this.sides['-1'], this.snow]) { this.scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
      dropWater();
    }
    this.loc = locById(route.loc);
    this.scenery = new Scenery(this.scene, this.loc, HALF + 0.35);
    this.fork.dress(this.loc.id);
    this.gate.title(route.arrive.replace('!', ''));
    const path = this.path = new THREE.Mesh(pathGeometry(HALF * 2 + 1, VIEW, 9), pathMaterial(this.pathX, this.loc.path, this.loc.lane, [[0, HALF]], this.pathEnd));
    path.position.y = 0.012; path.receiveShadow = true; path.renderOrder = -3;
    this.scene.add(path);
    const side = (dir: number) => {
      const m = new THREE.Mesh(pathGeometry(HALF * 2 + 1, SIDE_LEN, 1), pathMaterial({ value: 0 }, this.loc.path, this.loc.lane, [[0, HALF]]));
      m.rotation.y = -dir * Math.PI / 2;
      m.position.y = 0.014; m.receiveShadow = true; m.renderOrder = -2;
      this.scene.add(m);
      return m;
    };
    this.sides = { '-1': side(-1), '1': side(1) };
    this.snow = weather({ weather: 'snow', weatherColors: [0xffffff] }, this.scenery.sc);
    this.scene.add(this.snow);
  }

  /** Do 1280 px na dłuższym boku: ostro na telefonie, a karta nadąża. */
  private resize() {
    const w = innerWidth, h = innerHeight, k = Math.min(Math.min(devicePixelRatio || 1, 2), 1280 / Math.max(w, h));
    this.r.setSize(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 70 : 56;
    this.camera.updateProjectionMatrix();
    this.wide = Math.tan(this.camera.fov * Math.PI / 360) * this.camera.aspect * 6.4;
  }

  /** Mieszkańcy przy bramie; wołane raz, gdy wczytają się modele. */
  setCrowd() {
    if (this.crowd.length) return;
    const colors = ['#d8a73c', '#4e7c44', '#8a5aa0', '#3f7ca0', '#d0623a', '#e6dcc4'];
    [[-2.35, 1.5], [2.35, 1.5], [-3.3, 2.7], [3.3, 2.7], [-1.45, 0.2], [1.45, 0.2]].forEach(([x, z], i) => {
      const h = HEROES[(i * 3 + 1) % HEROES.length], a = new Avatar(colors[i], -1, 0, { ...DEFAULT_LOOK, ...h.look, hairColor: [0x5a3a1e, 0xd8d4cc, 0xe8c878, 0x2a1a10, 0xb8562a, 0x5a3a1e][i] }, h.id);
      a.root.position.set(x, 0, z); a.body.rotation.y = -x * 0.12;
      this.gate.group.add(a.root);
      this.crowd.push({ a, phase: i * 1.7 });
    });
  }

  setHero(h: Hero, suit: SuitId = 'none') {
    if (this.avatar) this.holder.remove(this.avatar.root);
    this.avatar = new Avatar(h.color, -1, Math.PI, { ...DEFAULT_LOOK, ...h.look, suit }, h.id);
    this.holder.add(this.avatar.root);
  }

  reset() {
    for (const m of this.obs.values()) this.scene.remove(m);
    this.obs.clear();
    for (const v of this.zones.values()) { this.scene.remove(v.group); v.dispose(); }
    this.zones.clear();
    this.tilt = this.lean = 0; this.feastT = 0; this.gate.group.visible = false;
  }

  /** Ekran tytułowy: goniec biegnie na kamerę, a za nim przez las wali zamieć. sway: kołysze się na boki, żeby było widać pelerynę (stroje). */
  menu(dt: number, sway = false) {
    this.t += dt;
    const t = this.t, run = { speed: 4.6, height: 0, kickT: -1, inLane: false, crouch: 0, stumble: 0, t, power: null, powerLeft: 0 };
    this.holder.position.set(0, 0, 0); this.holder.rotation.set(0, 0, 0);
    this.avatar.pose(run, dt);
    this.avatar.body.rotation.set(0, sway ? Math.sin(t * 0.9) * 1.1 : 0, 0); this.avatar.body.position.z = 0;
    this.scenery.front(true);
    this.scenery.gap(1e4, false, false);
    this.scenery.update(dt, -t * 6, t);
    this.pathX.value = VIEW - (t * 6) % VIEW; this.pathEnd.value = -1e4;
    this.fork.group.visible = this.sides['1'].visible = this.sides['-1'].visible = false;
    this.berries.mesh.count = 0;
    this.storm.menu(t);
    this.snow.geometry.setDrawRange(0, 700);
    this.avatar.root.position.set(0, 0, 0);
    const tall = this.camera.aspect < 1;
    this.camera.position.set(tall ? 0.25 : 0.1, 1.35, tall ? 4.3 : 4.6).add(this.fx.update(dt));
    this.camera.lookAt(tall ? 0 : -0.12, tall ? 1.05 : 1.25, 0);
    present(this.scene, this.camera);
  }

  /** Finał: goniec staje przed bramą, odwraca się do nas i wiwatuje, a nad osadą strzelają fajerwerki. */
  feast(run: Run, dt: number) {
    this.feastT += dt;
    run.coast(dt);
    if ((this.bang -= dt) <= 0) {
      this.bang = 0.2 + Math.random() * 0.22;
      const c = [[0xff5a4a, 0xffd0a0], [0xffd23f, 0xfff2b0], [0x7fe0ff, 0xffffff], [0x9dff7a, 0xf4ffd0], [0xd8a0ff, 0xffffff]][Math.floor(Math.random() * 5)];
      const low = Math.random() < 0.45;   // część wybucha w świetle bramy, reszta nad dachem
      this.fx.burst(new THREE.Vector3((Math.random() - 0.5) * (low ? 5 : 10), low ? 3.6 + Math.random() * 2 : 9 + Math.random() * 5, -15 - Math.random() * 7), { n: 62, speed: 6.5, up: 0.8, gravity: 2.6, life: 1.5, spread: 0.1, size: 3, colors: c });
      this.fx.burst(new THREE.Vector3((Math.random() - 0.5) * 5, 5.2, 0.5), { n: 14, speed: 1.6, up: 0.4, gravity: 1.3, life: 2.4, spread: 2.5, size: 0.55, colors: [0xff5a4a, 0xffd23f, 0xffffff, 0x7fc24a, 0x8fa6ff] });   // konfetti
      this.onBang();
    }
    this.frame(run, dt);
  }
  leaveFeast() { this.feastT = 0; }
  onBang: () => void = () => {};

  event(e: Ev, run: Run) {
    const fx = this.fx, p = this.holder.position, at = (y: number, z = -0.3) => new THREE.Vector3(p.x, y, z);
    switch (e.kind) {
      case 'berry': fx.burst(new THREE.Vector3(e.at.lane * T.laneW, e.at.y, -0.6), { n: 6, speed: 2.2, up: 2, life: 0.45, colors: [0x8fa6ff, 0xffffff] }); break;
      case 'land': fx.burst(at(0.1), { n: 8, speed: 1.6, up: 0.6, gravity: 1, life: 0.6, soft: true, size: 0.7, colors: [this.loc.lane] }); break;
      case 'hit': fx.burst(at(1.2, -0.8), { n: 22, speed: 3.5, up: 2.5, life: 0.8, colors: [0xffffff, 0xffe14a] }); fx.burst(at(0.4, 1), { n: 16, speed: 3, up: 1.6, gravity: 0.5, life: 1.1, soft: true, size: 1.8, colors: [0xffffff, 0xd6e4f6] }); fx.shake(0.5); break;
      case 'miss': fx.burst(at(1.2, -1.5), { n: 60, speed: 5, up: 3, gravity: 5, life: 1.1, colors: [0x5a8a3a, 0x9a6a3a, 0xe0a02a] }); fx.shake(0.7); break;
      case 'turn': fx.burst(at(0.5, -2), { n: 26, speed: 4, up: 2.5, gravity: 3, life: 0.8, soft: true, size: 0.35, colors: this.loc.weatherColors }); break;
      case 'loop': fx.burst(at(1.4, -3), { n: 80, speed: 5, up: 2, gravity: 0, life: 1.4, colors: [0x7dff6a, 0xc8ff9a] }); break;
      case 'push': fx.burst(at(1.2, -1), { n: 90, speed: 6, up: 4, life: 1.4, gravity: 2, colors: [0xff5a4a, 0xfff2dc, 0x9dff7a] }); break;
      case 'steal': fx.burst(at(1.2, 0.4), { n: 5, speed: 1.6, up: 2.2, life: 0.7, gravity: 7, colors: [0x5a6fe0, 0x8fa6ff] }); break;
      case 'zonehit': if (e.zone.kind === 'house') { fx.burst(at(1.2, 0.5), { n: 40, speed: 3, up: 4, life: 0.9, gravity: 9, colors: [0x5a6fe0, 0x8fa6ff, 0xffd25a] }); break; }
        fx.burst(at(0.6, -0.4), { n: 70, speed: 4.5, up: 5, life: 1, gravity: 9, colors: e.zone.kind === 'flood' ? [0xbfe8f4, 0xffffff, 0x6fc4d8] : [0xfff2c0, 0xffc04a, 0xffffff] }); fx.shake(0.5); break;
      case 'zonepass': fx.burst(at(1.2, -1), { n: 50, speed: 5, up: 4, life: 1.1, gravity: 4, colors: e.zone.kind === 'flood' ? [0x7fe0e8, 0xffffff] : e.zone.kind === 'house' ? [0x8fa6ff, 0xffd25a, 0xffffff] : [0xffe07a, 0xffffff] }); break;
      case 'chest': fx.burst(at(0.9, -0.8), { n: 60, speed: 4, up: 5, life: 1.1, colors: e.power === 'magnet' ? [0x6fd0ff, 0xffffff] : e.power === 'coat' ? [0xff5a4a, 0xfff2dc] : GOLD }); break;
      case 'delivered': case 'mark': fx.burst(at(2.4, -2), { n: 90, speed: 6, up: 5, life: 1.6, gravity: 4, colors: [0xff5a4a, 0xffe14a, 0xffffff, 0x8fd0ff] }); break;
      case 'caught': fx.burst(at(1, 0.6), { n: 90, speed: 5, up: 3, gravity: 0.3, life: 1.8, soft: true, size: 3, colors: [0xffffff, 0xdfeaf8] }); break;
      case 'pass': if (e.ob.kind === 'stream') fx.burst(at(0.1, 0.6), { n: 12, speed: 2, up: 2.4, life: 0.5, colors: [0xbfe8f4, 0xffffff] }); break;
    }
    void run;
  }

  frame(run: Run, dt: number) {
    this.t += dt;
    const near = Math.max(0, 1 - run.storm / run.route.gap), tr = run.turning;
    // ---- obrót na rozstaju
    let yaw = 0;
    if (tr) { const u = Math.min(1, tr.t / T.turnTime); yaw = -tr.dir * (Math.PI / 2) * (ease(u) - (tr.swapped ? 1 : 0)); }
    // Do połowy zakrętu widać jeszcze stary rozstaj, choć sim ma już nowy odcinek.
    const old = !!tr && !tr.swapped;
    if (!old) {
      this.fork.set(run.seg.good, run.tricky);
      this.sides['1'].visible = run.isOpen(1); this.sides['-1'].visible = run.isOpen(-1);
    }
    if (!old) this.forkAt = run.seg.end;
    const z = run.x - this.forkAt;
    this.fork.group.visible = true;
    this.fork.update(z, this.t);
    this.sides['1'].position.z = this.sides['-1'].position.z = z;
    this.scenery.gap(z, this.sides['-1'].visible, this.sides['1'].visible);
    this.pathX.value = run.x % VIEW; this.pathEnd.value = z - HALF + 0.3;
    this.scenery.front(false);
    this.scenery.update(dt, run.x, this.t);

    // ---- przeszkody i jagody
    for (const o of run.obstacles) {
      if (old || o.at - run.x > 95) continue;
      let m = this.obs.get(o);
      if (!m) { m = makeObstacle(o, this.scenery.sc, this.scenery.sky.dir, this.loc.id); this.obs.set(o, m); this.scene.add(m); }
      m.position.z = -(o.at - run.x);
      if (o.kind === 'roller') m.userData.roll.rotation.x = -o.at * 1.1;
      if (o.kind === 'chest') {
        const u = m.userData;
        u.open = o.ok ? Math.min(1, (u.open ?? 0) + dt * 5) : 0;
        u.lid.rotation.x = -u.open * 1.9;
        // Zebrana skrzynia otwiera się, podskakuje i znika, zanim goniec ją minie.
        const gone = u.gone = o.ok ? Math.min(1, (u.gone ?? 0) + dt * 3.5) : 0, k = Math.max(0, (gone - 0.45) / 0.55);
        m.position.y = o.ok ? gone * 0.9 : Math.abs(Math.sin(this.t * 4)) * 0.1;
        m.scale.setScalar(Math.max(0.001, 1 - k * k)); m.visible = gone < 1;
      } else if (o.done && !o.ok && o.kind !== 'stream') {   // potrącona przeszkoda odlatuje na bok
        const u = m.userData;
        u.k = (u.k ?? 0) + dt;
        m.position.y = u.k * 5 - u.k * u.k * 9; m.position.z -= u.k * 9; m.rotation.x = -u.k * 7;
      }
    }
    for (const [o, m] of this.obs) if (!run.obstacles.includes(o)) { this.scene.remove(m); this.obs.delete(o); }
    for (const q of run.zones) {
      if (old || q.at - run.x > 95) continue;
      let v = this.zones.get(q);
      if (!v) { v = new ZoneView(q, this.scenery.sc, this.scenery.sky.dir, this.loc.id); this.zones.set(q, v); this.scene.add(v.group); }
      v.update(run.x, this.t, run.lat);
    }
    for (const [q, v] of this.zones) if (!run.zones.includes(q)) { this.scene.remove(v.group); v.dispose(); this.zones.delete(q); }
    this.berries.update(old ? [] : run.berries, run.x, this.t, run.power === 'magnet' ? this.hand.set(run.lat, 1.1 + run.height, -0.2) : null);

    // ---- brama osady
    const gz = run.gate > 0 ? run.x - run.gate - 10 : -1e3;
    this.gate.group.visible = gz > -108 && gz < 9 && !old;
    if (this.gate.group.visible) {
      this.gate.update(gz, this.t);
      for (const { a, phase } of this.crowd) {
        const w = Math.sin(this.t * 7 + phase), hop = Math.max(0, Math.sin(this.t * 6 + phase)) * 0.16;
        a.armL.rotation.set(0, 0, -2.5 + w * 0.3); a.armR.rotation.set(0, 0, 2.5 + w * 0.3);
        a.apply(this.t, gz > -45 ? hop : 0);
      }
    }

    // ---- goniec
    const air = run.height > 0;
    this.avatar.pose({ speed: run.over ? 0 : 3.4 + run.speed * 0.3, height: run.height, kickT: -1, inLane: false, crouch: run.sliding ? 1 : 0, stumble: run.stumble > 0.5 ? run.stumble : 0, t: this.t, power: run.power, powerLeft: run.powerLeft }, dt);
    this.tilt += ((run.sliding ? 1.05 : 0) - this.tilt) * Math.min(1, dt * 14);
    this.lean += ((run.lane * T.laneW - run.lat) * -0.22 + (tr ? -tr.dir * 0.28 : 0) - this.lean) * Math.min(1, dt * 14);
    this.holder.position.set(run.lat, 0, 0);
    this.holder.rotation.y = yaw;
    this.avatar.body.rotation.set(this.tilt, Math.PI, this.lean);
    this.avatar.body.position.z = -this.tilt * 0.75;
    if (run.sliding && !run.over) this.fx.burst(new THREE.Vector3(run.lat, 0.1, 0.1), { n: 2, speed: 1.4, up: 0.8, gravity: 1, life: 0.6, soft: true, size: 0.7, colors: [this.loc.lane] });
    if (!air && !run.sliding && !run.over && (this.stepT -= dt * run.speed) <= 0) {
      this.stepT = 2.6;
      this.fx.burst(new THREE.Vector3(run.lat, 0.06, 0.25), { n: 3, speed: 0.6, up: 0.6, gravity: 0.5, life: 0.6, spread: 0.25, size: 0.5, soft: true, colors: [near > 0.5 ? 0xf0f5ff : this.loc.lane] });
      this.onStep();
    }

    // ---- zamieć i kamera
    this.snow.geometry.setDrawRange(0, Math.round(900 * Math.max(0, near * 1.2 - 0.08)));
    const shake = this.fx.update(dt), back = 5.2 + near * 0.5, x = run.lat * 0.72;
    this.at.set(x, 3.6, back).add(shake);
    this.look.set(x * 0.9, 1.15, -6.5);
    // Finał: kamera zjeżdża niżej i bliżej, a goniec odwraca się twarzą do nas z rękami w górze.
    const f = ease(Math.min(1, Math.max(0, (this.feastT - 0.5) / 1.5)));
    if (this.feastT > 0) {
      const a = this.avatar, tall = this.camera.aspect < 1;
      a.body.rotation.set(0, Math.PI * (1 + f), 0);
      if (f > 0.4) {
        const w = Math.sin(this.t * 8) * 0.25;
        a.armL.rotation.set(0, 0, -2.6 + w); a.armR.rotation.set(0, 0, 2.6 + w); a.leg.rotation.set(0, 0, 0); a.other.rotation.set(0, 0, 0);
        a.apply(this.t, Math.abs(Math.sin(this.t * 5)) * 0.28);
      }
      this.at.lerp(this.hand.set(0, tall ? 2.3 : 1.9, tall ? 8.2 : 6.4), f);
      this.look.lerp(this.hand.set(0, tall ? 1.9 : 2.5, -6), f);
    }
    if (yaw) for (const v of [this.at, this.look]) { v.x -= run.lat; v.applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw); v.x += run.lat; }
    this.camera.position.copy(this.at);
    this.camera.lookAt(this.look);
    this.camera.updateMatrixWorld();
    this.storm.run(this.t, yaw ? near * 0.4 : near, this.at, this.wide);
    present(this.scene, this.camera);
  }
  private forkAt = 0;
}

export function webglProblem(): string | null {
  return document.createElement('canvas').getContext('webgl2') ? null : 'Ta przeglądarka nie ma WebGL2, bez którego las się nie narysuje. Otwórz grę w aktualnym Chrome albo Safari.';
}
