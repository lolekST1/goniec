// Przedmioty na torze: kłoda, głaz, monety, skrzynia, kwiat paproci i pole podpowiedzi. Geometrie i materiały wspólne dla całej gry.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Build, lumpy, rng } from './flora.ts';
import { glowTexture } from './tex.ts';
import { goldMetal, metal, rim } from './shade.ts';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mix = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
const glow = (color: number, opacity = 0.9) => new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

/** Pole podpowiedzi: jasna ramka, miękki środek i strzałki w kierunku biegu. */
function zoneTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.roundRect(8, 8, 112, 240, 18); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 9; g.stroke();
  g.lineWidth = 15; g.lineCap = g.lineJoin = 'round';
  for (const y of [58, 118, 178]) { g.beginPath(); g.moveTo(36, y + 24); g.lineTo(64, y); g.lineTo(92, y + 24); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const lam = () => rim(new THREE.MeshLambertMaterial({ vertexColors: true }));
export const M = {
  paint: lam(), gold: goldMetal(), copper: metal('#5a2408', '#e07a2a', '#ffd9a0'), iron: metal('#20242c', '#7d8794', '#e8f0f8'),
  petal: new THREE.MeshBasicMaterial({ color: 0xff5a3a, vertexColors: true, side: THREE.DoubleSide }), heart: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 0.9) }),
  red: new THREE.MeshBasicMaterial({ map: zoneTexture(), color: new THREE.Color(1.5, 0.16, 0.1), transparent: true, opacity: 0.85, depthWrite: false, fog: false }),
  gGold: glow(0xffc030, 0.45), gChest: glow(0xffb030, 0.7), gFern: glow(0xff6a3a, 0.9),
};

function log() {
  const b = new Build(), r = rng(4), g = new THREE.CylinderGeometry(0.27, 0.29, 2.0, 22, 14, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {   // bruzdy kory wzdłuż pnia
    const a = Math.atan2(p.getZ(i), p.getX(i)), y = p.getY(i), k = 1 + 0.045 * Math.sin(a * 11 + Math.sin(y * 5) * 1.2) + 0.03 * Math.sin(y * 9 + a * 3);
    p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  g.rotateZ(Math.PI / 2);
  b.add(g, (q, n) => {
    const a = Math.atan2(q.z, q.y), c = mix(0x3c2414, 0x9a683c, 0.5 + 0.5 * Math.sin(a * 11 + Math.sin(q.x * 5) * 1.2));
    return c.lerp(new THREE.Color(0x6f9c3a), Math.max(0, n.y - 0.55) * 1.9 * Math.max(0, Math.sin(q.x * 4 + 1) + 0.35));
  });
  for (const s of [-1, 1]) b.add(new THREE.RingGeometry(0.001, 0.275, 22, 9).rotateY(s * Math.PI / 2).translate(s * 1.0, 0, 0), q => {
    const d = Math.hypot(q.y, q.z) / 0.275;
    return d > 0.93 ? new THREE.Color(0x4a2e1a) : mix(0xb88a55, 0xf0d0a0, 0.5 + 0.5 * Math.cos(d * 28)).multiplyScalar(1 - d * 0.12);
  });
  b.add(new THREE.CylinderGeometry(0.05, 0.08, 0.34, 8).rotateX(-0.6).translate(0.55, 0.34, -0.12), 0x7a5230);
  b.add(new THREE.CylinderGeometry(0.05, 0.05, 0.01, 8).rotateX(-0.6).translate(0.55, 0.482, -0.217), 0xe8c898);
  for (let i = 0; i < 3; i++) b.add(new THREE.SphereGeometry(0.1 - i * 0.02, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.45, 1).translate(-0.62 + i * 0.13, 0.1 - i * 0.09 + r() * 0.02, 0.25), (_, n) => mix(0xb0541e, 0xffc070, n.y));   // huba
  return b.geo();
}
function rock() {
  const b = new Build();
  b.add(lumpy(new THREE.IcosahedronGeometry(0.58, 4), 0.16, 2.2, 3.4), (q, n) => {
    const c = mix(0x5a5c66, 0xb9b6b0, 0.45 + n.y * 0.35 + 0.18 * Math.sin(q.x * 9 + q.y * 14) * Math.sin(q.z * 11));
    return c.lerp(new THREE.Color(0x6c9c36), Math.max(0, Math.min(1, (n.y - 0.35 + 0.2 * Math.sin(q.x * 13 + q.z * 9)) * 2.4)));
  });
  return b.geo();
}

/** Moneta: podniesiony rant i pięcioramienna gwiazda z obu stron. */
function coin(R: number, h: number) {
  const prof = [[0, -h * 0.3], [R * 0.76, -h * 0.3], [R * 0.8, -h * 0.5], [R * 0.95, -h * 0.5], [R, -h * 0.32], [R, h * 0.32], [R * 0.95, h * 0.5], [R * 0.8, h * 0.5], [R * 0.76, h * 0.3], [0, h * 0.3]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(prof, 32).rotateX(Math.PI / 2);
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, q = R * (i % 2 ? 0.27 : 0.6); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  const star = new THREE.ExtrudeGeometry(s, { depth: h * 0.7, bevelEnabled: true, bevelThickness: h * 0.18, bevelSize: R * 0.04, bevelSegments: 2 }).translate(0, 0, -h * 0.35);
  return mergeGeometries([body.toNonIndexed(), star].map(g => { const x = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(x.attributes)) if (k !== 'position' && k !== 'normal') x.deleteAttribute(k); return x; }))!;
}

const plank = (q: THREE.Vector3) => mix(0x5a3216, 0xa8693a, 0.55 + 0.3 * Math.sin(q.x * 40) * Math.sin(q.y * 7 + q.x * 3) + 0.2 * Math.sin(Math.floor((q.y + q.z * 0.3) / 0.125) * 5));
function chestWood() {
  const b = new Build();
  for (let i = 0; i < 4; i++) b.add(new THREE.BoxGeometry(0.88, 0.115, 0.58, 6, 1, 1).translate(0, 0.065 + i * 0.123, 0), plank);
  return b.geo();
}
const bandU = (x: number, w: number) => new THREE.BoxGeometry(w, 0.52, 0.64).translate(x, 0.25, 0);
const merge = (...g: THREE.BufferGeometry[]) => mergeGeometries(g.map(x => { const y = x.index ? x.toNonIndexed() : x; y.deleteAttribute('uv'); return y; }))!;
const half = (r: number, w: number, x: number) => new THREE.CylinderGeometry(r, r, w, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(x, 0, 0.3);
function lidWood() {
  const b = new Build();
  b.add(new THREE.CylinderGeometry(0.29, 0.29, 0.88, 14, 6, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 0, 0.3), plank);
  return b.geo();
}

/** Kwiat paproci: dwa wieńce zagiętych płatków, jaśniejszych ku środkowi. */
function petals() {
  const b = new Build(), n = V(0, 1, 0);
  for (const [k, R, lift, turn] of [[8, 0.62, 0.1, 0], [8, 0.42, 0.3, 0.39]] as number[][]) for (let i = 0; i < k; i++) {
    const a = (i / k) * Math.PI * 2 + turn, d = V(Math.cos(a), 0, Math.sin(a)), s = V(-d.z, 0, d.x);
    const at = (t: number, w: number) => d.clone().multiplyScalar(R * t).addScaledVector(s, w * R * 0.3 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08))).setY(lift * Math.sin(t * 2.2) + t * t * 0.1 + (w ? 0.03 : 0));
    const c = (t: number) => new THREE.Color(1, 0.35 + 0.65 * (1 - t), 0.2 + 0.5 * (1 - t) ** 2).multiplyScalar(1.5);
    for (let j = 0; j < 5; j++) { const t = j / 5, u = (j + 1) / 5; for (const w of [-1, 1]) { b.tri([at(t, 0), at(u, 0), at(u, w)], [n, n, n], [c(t), c(u), c(u).multiplyScalar(0.7)]); b.tri([at(t, 0), at(u, w), at(t, w)], [n, n, n], [c(t), c(u).multiplyScalar(0.7), c(t).multiplyScalar(0.7)]); } }
  }
  return b.geo();
}
function fernStem() {
  const b = new Build();
  b.add(new THREE.CylinderGeometry(0.02, 0.035, 0.9, 7).translate(0, -0.47, 0), p => mix(0x1f5a24, 0x6fc04a, (p.y + 0.9)));
  for (let i = 0; i < 6; i++) { const a = i * 1.05, l = 0.5; for (let k = 0; k < 6; k++) { const t = k / 6, c = mix(0x1f5a2a, 0x8fe06a, t), p = V(Math.cos(a) * l * t, -0.8 + 0.35 * Math.sin(t * 2.6), Math.sin(a) * l * t), w = 0.13 * (1 - t) + 0.02; for (const s of [-1, 1]) b.tri([p, p.clone().add(V(Math.cos(a) * 0.1, 0.01, Math.sin(a) * 0.1)), p.clone().add(V(-Math.sin(a) * s * w + Math.cos(a) * 0.06, -0.02, Math.cos(a) * s * w + Math.sin(a) * 0.06))], [V(0, 1, 0), V(0, 1, 0), V(0, 1, 0)], [c, c, c]); } }
  return b.geo();
}

export const G = {
  log: log(), rock: rock(), coin: coin(0.28, 0.08), big: coin(0.45, 0.13),
  chest: chestWood(),
  chestMetal: merge(bandU(-0.3, 0.09), bandU(0.3, 0.09), new THREE.BoxGeometry(0.93, 0.06, 0.63).translate(0, 0.03, 0), new THREE.BoxGeometry(0.93, 0.05, 0.63).translate(0, 0.49, 0), new THREE.BoxGeometry(0.17, 0.2, 0.05).translate(0, 0.42, 0.32), new THREE.BoxGeometry(0.17, 0.2, 0.05).translate(0, 0.42, -0.32)),
  lid: lidWood(), lidMetal: merge(half(0.315, 0.09, -0.3), half(0.315, 0.09, 0.3), half(0.305, 0.05, -0.43), half(0.305, 0.05, 0.43)),
  petals: petals(), heart: new THREE.IcosahedronGeometry(0.1, 2), stem: fernStem(),
  zone: new THREE.PlaneGeometry(1.8, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5),   // rośnie od z=0 w stronę -z
};
