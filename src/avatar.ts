// Postać gracza z prostych brył: tunika w kolorze profilu, pas, włosy, buty, cień pod stopami.
// Animacje: bieg z obiektu Runner (sim.ts) albo uniesienie kolana (podbijanka).
import * as THREE from 'three';
import { glowTexture } from './tex.ts';
import { quality } from './gfx.ts';
import { rim } from './shade.ts';
import type { Runner } from './sim.ts';
import type { Look } from './types.ts';
import { DEFAULT_LOOK, suitById } from './look.ts';
import type { Suit } from './look.ts';
import { RIG, makeRig, modelReady } from './meshAvatar.ts';
import type { Rig } from './meshAvatar.ts';
import { Cape } from './cape.ts';

const mat = (color: number | string) => rim(new THREE.MeshLambertMaterial({ color }));
const PANTS_DEF = 0x4a3423, SHOE = 0x2a1a10, BELT = 0x6b4a1c, EYES = 0x1d1410;
const FLOWERS = [0xff4a4a, 0xffe04a, 0xffffff, 0x5a8cff, 0xff8ad0];

const at = <T extends THREE.Object3D>(m: T, x: number, y: number, z = 0) => { m.position.set(x, y, z); return m; };
const ball = (r: number, m: THREE.Material, x: number, y: number, z = 0) => at(new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), m), x, y, z);
/** Głowa ludzika z brył: włosy, nakrycie głowy i zarost według wyglądu z profilu. Twarz patrzy w lokalne +z. */
function head(look: Look, outfit: THREE.Color): THREE.Object3D[] {
  const skin = mat(look.skin), hair = mat(look.hairColor);
  const out: THREE.Object3D[] = [
    ball(0.22, skin, 0, 1.86), ball(0.1, skin, 0, 1.67),                     // głowa, szyja
    ball(0.032, mat(EYES), -0.075, 1.9, 0.19), ball(0.032, mat(EYES), 0.075, 1.9, 0.19),
    ball(0.035, skin, 0, 1.85, 0.215),                                         // nos
  ];
  if (look.hair !== 'none') out.push(at(new THREE.Mesh(new THREE.SphereGeometry(0.235, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), hair), 0, 1.9));
  if (look.hair === 'long') out.push(at(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.5, 0.12), hair), 0, 1.7, -0.15));
  if (look.hair === 'bun') out.push(ball(0.11, hair, 0, 2.05, -0.12));
  if (look.hair === 'braid') {
    for (let i = 0; i < 5; i++) out.push(ball(0.075 - i * 0.007, hair, 0, 1.8 - i * 0.1, -0.21 - i * 0.015));
    out.push(ball(0.04, mat(0xd8342a), 0, 1.33, -0.28));                     // wstążka
  }
  if (look.beard) out.push(at(new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8).scale(1, 0.7, 0.6), hair), 0, 1.72, 0.12));
  if (look.head === 'wreath') {
    const ring = at(new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 6, 20).rotateX(Math.PI / 2), mat(0x3f8a3a)), 0, 2.0);
    ring.rotation.x = -0.15;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ring.add(ball(0.05, mat(FLOWERS[i % FLOWERS.length]), Math.cos(a) * 0.21, 0.03, Math.sin(a) * 0.21));
    }
    out.push(ring);
  } else if (look.head === 'cap') {
    const c = mat(outfit.clone().multiplyScalar(0.7).getHex());
    out.push(at(new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), c), 0, 1.92),
      at(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 14).scale(1, 1, 0.8), c), 0, 1.94, 0.2));
  } else if (look.head === 'band') {
    out.push(at(new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.025, 6, 20).rotateX(Math.PI / 2), mat(0xd8342a)), 0, 1.97));
  }
  return out;
}

/** Strój bohatera: maska, emblemat na piersi, ozdoba głowy (ludzik z brył). */
function suitParts(s: Suit): THREE.Object3D[] {
  const acc = mat(s.accent), m = mat(s.mask);
  const at = (o: THREE.Object3D, x: number, y: number, z = 0, rx = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, 0, rz); return o; };
  const mesh = (g: THREE.BufferGeometry, mt: THREE.Material) => new THREE.Mesh(g, mt);
  const mask = at(mesh(new THREE.BoxGeometry(0.4, 0.09, 0.12), m), 0, 1.9, 0.14);   // maska na oczy (oczy wystają przed nią)
  const parts: THREE.Object3D[] = [];
  // Emblemat na piersi.
  const em: Record<Suit['emblem'], () => THREE.Object3D> = {
    bolt: () => at(mesh(new THREE.BufferGeometry().setFromPoints([
      [0.02, 0.11], [-0.07, -0.01], [0, -0.01], [-0.03, -0.12], [0.07, 0.02], [0, 0.02], [0.02, 0.11]].map(([x, y]) => new THREE.Vector3(x, y, 0))).setIndex([0, 1, 5, 1, 2, 5, 2, 4, 5, 2, 3, 4]), acc), 0, 1.33, 0.31),
    moon: () => at(mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 16, Math.PI * 1.3), acc), 0, 1.33, 0.31, 0, 0.9),
    leaf: () => at(mesh(new THREE.SphereGeometry(0.08, 8, 6).scale(0.6, 1.2, 0.2), acc), 0, 1.33, 0.3, 0, 0.5),
    gem: () => at(mesh(new THREE.OctahedronGeometry(0.08).scale(0.8, 1.1, 0.4), acc), 0, 1.33, 0.31),
    flame: () => at(mesh(new THREE.ConeGeometry(0.06, 0.18, 6).scale(1, 1, 0.4), acc), 0, 1.35, 0.3),
  };
  const emblem = em[s.emblem]();
  if (s.emblem === 'bolt') (emblem as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: s.accent, side: THREE.DoubleSide });
  // Ozdoba głowy.
  const pair = (f: (k: number) => THREE.Object3D) => [f(-1), f(1)];
  switch (s.head) {
    case 'crest': parts.push(...pair(k => at(mesh(new THREE.ConeGeometry(0.05, 0.2, 4).scale(0.4, 1, 1), acc), k * 0.2, 1.98, -0.02, 0, -k * 0.9))); break;   // skrzydełka na skroniach
    case 'ears': parts.push(...pair(k => at(mesh(new THREE.ConeGeometry(0.07, 0.17, 4), m), k * 0.13, 2.08, -0.02, 0, -k * 0.25))); break;
    case 'horns': parts.push(...pair(k => at(mesh(new THREE.ConeGeometry(0.045, 0.22, 6), acc), k * 0.14, 2.07, 0.02, -0.4, -k * 0.5))); break;
    case 'feathers': parts.push(...[-1, 0, 1].map(k => at(mesh(new THREE.ConeGeometry(0.04, 0.32, 5).scale(1, 1, 0.4), k ? acc : mat(s.mask)), k * 0.08, 2.12, -0.08, -0.4, -k * 0.35))); break;
    case 'antlers':
      for (const k of [-1, 1]) {
        const a = at(new THREE.Group(), k * 0.14, 2.02, 0, 0, -k * 0.35);
        a.add(at(mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.3, 5), mat(0xd9c49a)), 0, 0.15),
          at(mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.14, 5), mat(0xd9c49a)), k * 0.05, 0.22, 0, 0, -k * 0.8),
          at(mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.12, 5), mat(0xd9c49a)), -k * 0.04, 0.12, 0, 0, k * 0.7));
        parts.push(a);
      }
      break;
  }
  return [mask, emblem, ...parts];
}

// Przysiad: kąt uda w przód (rad) przy pełnym przysiadzie; RIG_LEG: przybliżona długość uda i goleni modelu
// w jednostkach sceny (do obniżenia ciała, żeby stopy zostały na ziemi).
const CROUCH_THIGH = 1.0, RIG_LEG = 0.43;

export class Avatar {
  root = new THREE.Group();
  body = new THREE.Group();
  leg: THREE.Object3D; other: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D;
  private shadow: THREE.Mesh;
  private aura: THREE.Mesh;
  private phase = 0; private wasAir = false; private squash = 0; private crouch = 0;
  private cape: Cape | null = null;   // peleryna stroju bohatera
  private rig: Rig | null = null;               // model ze szkieletem zamiast brył
  private side: number;

  /** side: -1 = czujnik na lewej nodze (ekranowo w lewo przy widoku z tyłu), +1 = na prawej. facing: obrót ciała. */
  /** model: id modelu 3D (modelOf w look.ts); niewczytany albo brak = ludzik z brył. */
  constructor(color: string, side: number, facing = Math.PI, look: Look = DEFAULT_LOOK, model?: string) {
    this.side = side;
    const suit = suitById(look.suit);
    const sx = -side;   // lewa noga postaci leży po lokalnym +x niezależnie od obrotu (ciało patrzy w lokalne +z)
    const m = modelReady(model);
    if (m) {
      // Stawy jak w ludziku z brył (pose/knee obracają je), ale niewidoczne: ich obroty przejmują kości.
      this.leg = new THREE.Group(); this.other = new THREE.Group(); this.armL = new THREE.Group(); this.armR = new THREE.Group();
      const rig = this.rig = makeRig(m, sx, color, look);
      rig.sync(this.leg, this.other, this.armL, this.armR);   // od razu ręce w dół i ugięte łokcie
      const fig = new THREE.Group();   // osobna grupa: body.scale służy do przysiadu po lądowaniu
      fig.scale.setScalar(m.scale);
      fig.add(rig.root);
      if (suit) {
        const a = m.anchor;
        this.cape = new Cape(a.capeW, a.capeL, suit.cape, suit.accent);
        this.cape.mesh.position.set(0, a.capeY, a.capeZ);
        fig.add(this.cape.mesh);
      }
      this.body.add(fig);
      this.root.add(this.body);
      this.body.rotation.y = facing;
      [this.shadow, this.aura] = this.decor();
      return;
    }
    const c = mat(suit?.body ?? color), SKIN = look.skin, PANTS = suit?.legs ?? PANTS_DEF;
    const add = (m: THREE.Object3D, x: number, y: number, z = 0) => { m.position.set(x, y, z); this.body.add(m); return m; };
    if (look.outfit === 'dress') add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.5, 0.95, 12), c), 0, 1.17);   // suknia do połowy uda
    else add(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.34, 0.78, 10), c), 0, 1.24);                           // tunika
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.09, 10), mat(suit?.accent ?? BELT)), 0, look.outfit === 'dress' ? 1.3 : 1.0);   // pas
    this.body.add(...head(suit ? { ...look, head: 'none' } : look, c.color));   // ozdoba głowy stroju zastępuje wianek/czapkę
    if (suit) {
      this.cape = new Cape(0.66, 1.15, suit.cape, suit.accent);
      this.cape.mesh.position.set(0, 1.62, -0.24);
      this.body.add(...suitParts(suit), this.cape.mesh);
    }
    const limb = (len: number, r: number, m: THREE.Material, x: number, y: number, end?: THREE.Mesh) => {
      const pivot = new THREE.Group();
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.85, len, 8), m);
      mesh.position.y = -len / 2;
      pivot.add(mesh);
      if (end) { end.position.y = -len; pivot.add(end); }
      pivot.position.set(x, y, 0);
      this.body.add(pivot);
      return pivot;
    };
    const shoe = () => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.1, 0.3), mat(SHOE)); s.geometry.translate(0, 0, 0.06); return s; };   // czubek buta do przodu (lokalne +z)
    const hand = () => new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mat(SKIN));
    this.leg = limb(0.86, 0.11, mat(PANTS), sx * 0.14, 0.88, shoe());
    this.other = limb(0.86, 0.11, mat(PANTS), -sx * 0.14, 0.88, shoe());
    this.armL = limb(0.62, 0.075, c, -0.38, 1.56, hand());
    this.armR = limb(0.62, 0.075, c, 0.38, 1.56, hand());
    this.root.add(this.body);
    this.body.rotation.y = facing;
    [this.shadow, this.aura] = this.decor();
  }

  /** Cień pod stopami i aura mocy. */
  private decor(): [THREE.Mesh, THREE.Mesh] {
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.45, 20).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x000000, alphaMap: glowTexture(), transparent: true, opacity: 0.5, depthWrite: false }));
    shadow.position.y = 0.035;
    const aura = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 32).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffd23f, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    aura.position.y = 0.05;
    aura.visible = false;
    this.body.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true; });
    this.root.add(shadow, aura);
    return [shadow, aura];
  }

  pose(r: Runner, dt: number) {
    this.phase += r.speed * dt * 2.2;
    const air = r.height > 0;
    const s = r.speed > 0.3 && !air ? Math.sin(this.phase) * Math.min(1, r.speed / 3) * 0.8 : 0;
    this.leg.rotation.x = s; this.other.rotation.x = -s;
    // Po skosie: ręka po stronie +x (lewa postaci) w przeciwfazie do nogi po +x; leg leży po +x, gdy -side > 0.
    const legPlusX = -this.side > 0 ? s : -s;
    this.armR.rotation.x = -legPlusX; this.armL.rotation.x = legPlusX;
    this.armL.rotation.z = this.armR.rotation.z = 0;
    if (air) { this.leg.rotation.x = -1.2; this.other.rotation.x = 0.3; this.armL.rotation.z = -0.6; this.armR.rotation.z = 0.6; }  // kolano w górę, ręce w bok
    if (r.kickT >= 0) this.leg.rotation.x = 0.9 * Math.sin((r.kickT / 0.5) * Math.PI);                                              // noga w tył
    this.leg.rotation.z = r.inLane ? -this.side * 0.4 : 0;   // noga w bok, na zewnątrz (rotation.z > 0 = stopa w -x świata)
    // Przysiad pod belką (r.crouch: 1 = przysiad, 0,5 = ugięcie): uda w przód, ręce przed siebie, ciało niżej.
    this.crouch += (r.crouch - this.crouch) * Math.min(1, dt * 10);
    let drop = 0;
    if (this.crouch > 0.01 && !air) {
      const rx = -CROUCH_THIGH * this.crouch;
      this.leg.rotation.x = this.other.rotation.x = rx;
      this.armL.rotation.x = this.armR.rotation.x = -1.1 * this.crouch;
      // Model: kolano zgina się samo (meshAvatar knee), goleń prawie pionowo; ludzik z brył ma prostą nogę 0,86.
      drop = this.rig ? RIG_LEG * (2 - Math.cos(rx) - Math.cos(rx * 0.4)) : 0.86 * (1 - Math.cos(rx));
    }
    if (this.wasAir && !air) this.squash = 1;                // lądowanie: przysiad sprężynki
    this.wasAir = air;
    this.squash = Math.max(0, this.squash - dt * 5);
    const bob = r.speed > 0.3 && !air ? Math.abs(Math.sin(this.phase)) * 0.06 : 0;
    this.body.position.y = r.height + bob - this.squash * 0.12 - drop;
    this.body.scale.set(1 + this.squash * 0.08, 1 - this.squash * 0.1, 1 + this.squash * 0.08);
    const lx = r.inLane ? this.side * 1.35 : 0;
    this.body.position.x += (lx - this.body.position.x) * Math.min(1, dt * 8);
    this.body.visible = r.stumble <= 0 || Math.sin(r.t * 30) > 0;   // miganie po potknięciu
    this.ground(r.height, this.body.position.x);
    this.setAura(r.power === 'magnet' ? 0x6fd0ff : r.power === 'x2' ? 0xffd23f : null, r.t, r.powerLeft);
    // Peleryna unosi się z prędkością i w skoku, lekko faluje. W ślizgu przylega do pleców, inaczej wbija się w drogę.
    const go = air || this.crouch > 0.01 ? 0 : Math.min(1, r.speed / 3);
    this.cape?.wave(r.t, Math.min(1, r.speed / 7 + (air ? 0.4 : 0)) * (air ? 1 : 1 - this.crouch));
    if (this.rig) {
      this.rig.elbow = RIG.elbow + 0.85 * go;   // w biegu łokcie zgięte, tułów lekko w przód
      this.rig.happy = air || !!r.power;
      this.rig.sync(this.leg, this.other, this.armL, this.armR, 0.09 * go);
    }
  }

  /** Podbijanka: kąt uda z czujnika (stopnie) unosi kolano nogi z czujnikiem. */
  knee(deg: number, t: number) {
    const k = Math.min(1.5, Math.max(0, deg) * Math.PI / 180);
    this.leg.rotation.x = -k;
    this.other.rotation.x = 0;
    this.armL.rotation.x = this.armR.rotation.x = 0;
    this.armL.rotation.z = -0.25 - k * 0.3; this.armR.rotation.z = 0.25 + k * 0.3;   // ręce w bok dla równowagi
    this.body.position.y = Math.sin(t * 2) * 0.015;
    this.ground(0, 0);
    this.cape?.wave(t, 0);
    if (this.rig) this.rig.happy = k > 0.7;
    this.rig?.sync(this.leg, this.other, this.armL, this.armR);
  }

  /** Wyprawa: stawy (leg/other/armL/armR) ustawione z zewnątrz według ruchu gracza; tu tylko cień, peleryna i kości modelu. */
  /** bend: skłon tułowia w przód (rad); ponytail: tylko postać z modelu, ludzik z brył się nie schyla. */
  apply(t: number, lift = 0, bend = 0) {
    this.body.position.y = lift;
    this.body.scale.set(1, 1, 1);
    this.ground(lift, this.body.position.x);
    this.cape?.wave(t, 0.06);
    if (this.rig) this.rig.happy = this.armR.rotation.z > 1.6 && this.armL.rotation.z < -1.6;   // obie ręce w górze
    this.rig?.sync(this.leg, this.other, this.armL, this.armR, bend);
  }

  private ground(h: number, x: number) {
    this.shadow.position.x = this.aura.position.x = x;
    const s = Math.max(0.4, 1 - h * 0.35);
    this.shadow.scale.setScalar(s);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = (quality() ? 0.5 : 0.6) * s;   // przy prawdziwych cieniach zostaje tylko przyciemnienie pod stopami
  }

  private setAura(color: number | null, t: number, left: number) {
    this.aura.visible = color !== null && (left > 2 || Math.sin(t * 20) > 0);   // miga przed końcem mocy
    if (color === null) return;
    (this.aura.material as THREE.MeshBasicMaterial).color.setHex(color);
    this.aura.scale.setScalar(1 + Math.sin(t * 6) * 0.12);
    this.aura.rotation.y = t;
  }
}
