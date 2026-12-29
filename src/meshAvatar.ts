// Postacie z modeli 3D ze szkieletem (tools/build_characters.py w Blenderze), plik public/models/<id>.glb: osobne części na wspólnych kościach.
// Avatar dalej obraca swoje „stawy” (leg/other/armL/armR); tutaj te obroty trafiają na kości, a kolana i łokcie się zginają.
// Model nie wczytał się (brak pliku) albo adres ma ?bryly = ludzik z brył.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { lookColors, lookMaterial, mergeParts, partsOf } from './modelLook.ts';
import type { Anchor } from './modelLook.ts';
import type { Look } from './types.ts';

export const RIG = {
  armRest: 0.25,   // ręce z pozy A przyciągnięte do tułowia (rad)
  elbow: 0.45,     // stałe ugięcie łokci
};

/** Kości z tools/build_characters.py; model z innym szkieletem odpada przy wczytaniu (gra zostaje przy bryłach). */
export const BONES = ['body', 'head', 'eye.L', 'eye.R', 'smile', 'laugh', 'thigh.L', 'shin.L', 'thigh.R', 'shin.R', 'arm.L', 'forearm.L', 'arm.R', 'forearm.R'];
const _q = new THREE.Quaternion();
/** Dzieci mniejsze od dorosłych (modele są znormalizowane do tej samej wysokości). */
const SCALE: Record<string, number> = { chlopiec: 0.8, dziewczynka: 0.8 };

/** scene: szkielet z jedną pustą siatką (kopiowany dla każdej postaci); parts: części do wyboru; cache: gotowe siatki według wyglądu. */
export interface Model { scene: THREE.Object3D; parts: Map<string, THREE.BufferGeometry>; cache: Map<string, THREE.BufferGeometry>; anchor: Anchor; scale: number }
const models = new Map<string, Promise<Model | null>>();
const ready = new Map<string, Model | null>();
const off = typeof location !== 'undefined' && new URLSearchParams(location.search).has('bryly');
/** Model już wczytany (null = brak, ludzik z brył). */
export const modelReady = (id: string | undefined) => (id && ready.get(id)) || null;

/** Wczytuje model raz na całą grę; brak pliku, szkieletu albo wymiarów = ludzik z brył. */
export function loadModel(id: string): Promise<Model | null> {
  if (off) return Promise.resolve(null);
  let p = models.get(id);
  if (!p) {
    p = load(id).catch(e => { console.warn(`Model ${id} niedostępny, zostaje ludzik z brył`, e); return null; })
      .then(m => { ready.set(id, m); return m; });
    models.set(id, p);
  }
  return p;
}

async function load(id: string): Promise<Model> {
  const gltf = await new GLTFLoader().loadAsync(`./models/${id}.glb`);
  const anchor = gltf.scene.getObjectByName('Rig')?.userData.anchor as Anchor | undefined;
  if (!anchor) throw new Error('GLB bez wymiarów (extras „anchor” z build_characters.py)');
  const meshes: THREE.SkinnedMesh[] = [];
  gltf.scene.traverse(n => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(n as THREE.SkinnedMesh); });
  const m = meshes[0];
  if (!m) throw new Error('GLB bez szkieletu');
  for (const n of BONES) if (!gltf.scene.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n))) throw new Error(`brak kości ${n}`);
  const parts = new Map(meshes.map(x => [x.name, x.geometry]));
  for (const x of meshes.slice(1)) x.removeFromParent();
  m.material = lookMaterial();
  m.frustumCulled = false;   // granice liczone z pozy spoczynkowej; noga w górę wychodzi poza nie
  m.userData.shared = true;  // geometria i materiał wspólne dla wszystkich kopii
  return { scene: gltf.scene, parts, cache: new Map(), anchor, scale: SCALE[id] ?? 1 };
}

/** Ile gotowych siatek trzymać na model. Klikanie w edytorze wyglądu robi nowe, stare wypadają. */
const KEEP = 8;
/** Siatka postaci dla wyglądu (też do rozgrzania w menu, zanim wystartuje bieg).
 *  ponytail: najdawniej użyta wypada bez liczenia właścicieli; gdyby jeszcze ktoś jej używał, three wyśle ją na GPU ponownie. */
export function modelGeometry(m: Model, color: string, look: Look): THREE.BufferGeometry {
  const names = partsOf(look), colors = lookColors(color, look), key = JSON.stringify([names, colors]);
  const g = m.cache.get(key) ?? mergeParts(m.parts, names, colors);
  m.cache.delete(key); m.cache.set(key, g);   // na koniec kolejki: świeżo użyta
  for (const [k, old] of m.cache) { if (m.cache.size <= KEEP) break; old.dispose(); m.cache.delete(k); }
  return g;
}

/** Obrót kości w układzie ciała (jak obrót Group w ludziku z brył), zamieniony na obrót lokalny kości. */
class Joint {
  private bone: THREE.Object3D; private rest: THREE.Quaternion; private toLocal: THREE.Quaternion; private fromLocal: THREE.Quaternion;
  constructor(bone: THREE.Object3D, root: THREE.Object3D) {
    this.bone = bone;
    this.rest = bone.quaternion.clone();
    const rootQ = root.getWorldQuaternion(new THREE.Quaternion()).invert();
    const parentQ = rootQ.multiply(bone.parent!.getWorldQuaternion(new THREE.Quaternion()));   // rodzic względem ciała
    this.fromLocal = parentQ; this.toLocal = parentQ.clone().invert();
  }
  set(e: THREE.Euler) {
    this.bone.quaternion.copy(this.toLocal).multiply(_q.setFromEuler(e)).multiply(this.fromLocal).multiply(this.rest);
  }
}

export interface Rig {
  root: THREE.Object3D;
  happy: boolean;   // śmiech zamiast uśmiechu
  elbow: number;    // ugięcie łokci (rad)
  sync: (leg: THREE.Object3D, other: THREE.Object3D, armL: THREE.Object3D, armR: THREE.Object3D, bend?: number) => void;
}

/** Kopia modelu dla jednej postaci. legSide: +1 = noga z czujnikiem po lokalnym +x (lewa postaci). */
export function makeRig(model: Model, legSide: number, color: string, look: Look): Rig {
  const root = cloneSkinned(model.scene), geo = modelGeometry(model, color, look);
  root.traverse(n => { if ((n as THREE.SkinnedMesh).isSkinnedMesh) (n as THREE.SkinnedMesh).geometry = geo; });
  root.updateMatrixWorld(true);
  const bone = (name: string) => {
    const b = root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));   // GLTFLoader usuwa kropki z nazw
    if (!b) throw new Error(`brak kości ${name}`);
    return b;
  };
  const j = (name: string) => new Joint(bone(name), root);
  const [near, far] = legSide > 0 ? ['L', 'R'] : ['R', 'L'];
  const thigh = j(`thigh.${near}`), shin = j(`shin.${near}`), thigh2 = j(`thigh.${far}`), shin2 = j(`shin.${far}`);
  const armNeg = j('arm.R'), foreNeg = j('forearm.R'), armPos = j('arm.L'), forePos = j('forearm.L');   // .L kości = +x
  const e = new THREE.Euler();
  // Kolano zgina się, gdy udo idzie w przód (stopa zwisa) i trochę przy wymachu w tył.
  const knee = (rx: number) => Math.min(1.6, Math.max(0, -rx) * 1.4 + Math.max(0, rx) * 0.5);
  const spine = j('body');   // uda i ręce są jej dziećmi: przy skłonie tułowia uda kontrujemy, ręce idą z tułowiem
  const head = j('head'), eyes = [bone('eye.L'), bone('eye.R')], smile = bone('smile'), laugh = bone('laugh'), off = Math.random() * 9;
  const rig: Rig = {
    root, happy: false, elbow: RIG.elbow,
    sync: (leg, other, armL, armR, bend = 0) => {
      spine.set(e.set(bend, 0, 0));   // bend > 0: tułów w przód
      thigh.set(e.set(leg.rotation.x - bend, 0, leg.rotation.z)); shin.set(e.set(knee(leg.rotation.x), 0, 0));
      thigh2.set(e.set(other.rotation.x - bend, 0, other.rotation.z)); shin2.set(e.set(knee(other.rotation.x), 0, 0));
      armNeg.set(e.set(armL.rotation.x, 0, armL.rotation.z + RIG.armRest)); foreNeg.set(e.set(-rig.elbow, 0, 0));
      armPos.set(e.set(armR.rotation.x, 0, armR.rotation.z - RIG.armRest)); forePos.set(e.set(-rig.elbow, 0, 0));
      // Twarz żyje sama: mruganie co ~3,5 s, lekki ruch głowy, co jakiś czas śmiech.
      const t = performance.now() / 1000 + off, b = t % 3.5, fun = rig.happy || t % 11 < 1.6;
      head.set(e.set(-bend * 0.6 + Math.sin(t * 1.1) * 0.025, Math.sin(t * 0.63) * 0.09, Math.sin(t * 0.9) * 0.03));
      const lid = b < 0.16 ? Math.max(0.08, Math.abs(b / 0.08 - 1)) : fun ? 0.86 : 1;
      for (const x of eyes) x.scale.y = lid;
      smile.scale.setScalar(fun ? 0.001 : 1); laugh.scale.setScalar(fun ? 1 : 0.001);
    },
  };
  return rig;
}
