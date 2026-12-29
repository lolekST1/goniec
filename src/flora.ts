// Bryły przyrody składane w kodzie: drzewa, trawa, kwiaty, grzyby, kamienie, ogniska. Każdy rekwizyt to jedna geometria
// z kolorami w wierzchołkach (jedno wywołanie rysowania na cały las). aTint: gdzie działa kolor instancji (korony, płatki).
import * as THREE from 'three';
import type { Deco, TreeKind } from './locations.ts';

type V3 = THREE.Vector3;
type Col = number | ((p: V3, n: V3) => THREE.Color);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const mixC = (a: number, b: number, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, t)));
export const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const SOLID = 0.97;   // uv pełnego pola w atlasie liści

/** Zbiera części w jedną geometrię: kolor, uv (karty liści albo pełne pole) i wagę koloru instancji. */
export class Build {
  private a: Record<'p' | 'n' | 'c' | 'u' | 't', number[]> = { p: [], n: [], c: [], u: [], t: [] };
  add(g: THREE.BufferGeometry, col: Col, tint = 0, card = false, normal?: (p: V3) => V3) {
    const x = g.index ? g.toNonIndexed() : g, P = x.attributes.position, N = x.attributes.normal, U = x.attributes.uv, a = this.a;
    const p = V(0, 0, 0), n = V(0, 0, 0), c0 = typeof col === 'number' ? new THREE.Color(col) : null;
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); n.fromBufferAttribute(N, i);
      if (normal) n.copy(normal(p)).normalize();
      const c = c0 ?? (col as (p: V3, n: V3) => THREE.Color)(p, n);
      a.p.push(p.x, p.y, p.z); a.n.push(n.x, n.y, n.z); a.c.push(c.r, c.g, c.b);
      a.u.push(card ? U.getX(i) * 0.5 : SOLID, card ? U.getY(i) : SOLID); a.t.push(tint);
    }
    g.dispose(); if (x !== g) x.dispose();
    return this;
  }
  /** Ręcznie sklejone trójkąty: pozycje, normalne, kolory po kolei. */
  tri(ps: V3[], ns: V3[], cs: THREE.Color[], tint = 0) {
    ps.forEach((p, i) => { this.a.p.push(p.x, p.y, p.z); this.a.n.push(ns[i].x, ns[i].y, ns[i].z); this.a.c.push(cs[i].r, cs[i].g, cs[i].b); this.a.u.push(SOLID, SOLID); this.a.t.push(tint); });
  }
  geo() {
    const g = new THREE.BufferGeometry(), at = (n: string, d: number[], k: number) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(d), k));
    at('position', this.a.p, 3); at('normal', this.a.n, 3); at('color', this.a.c, 3); at('uv', this.a.u, 2); at('aTint', this.a.t, 1);
    return g;
  }
}

/** Odkształca bryłę szumem z sinusów (kamień, głaz, korona). */
export function lumpy(g: THREE.BufferGeometry, amp: number, seed: number, f = 3) {
  const p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + amp * (Math.sin(v.x * f + seed) * Math.sin(v.y * f * 1.3 + seed * 2) + 0.5 * Math.sin(v.z * f * 1.7 + seed * 3 + v.x * 2));
    p.setXYZ(i, v.x * k, v.y * k, v.z * k);
  }
  g.computeVertexNormals();
  return g;
}

let leaves: THREE.Texture | null = null;
/** Atlas: lewa połowa = pęk liści (z przezroczystością), prawa = pełne pole dla brył. */
export function leafTexture() {
  if (leaves) return leaves;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d')!, r = rng(5);
  g.fillStyle = '#fff'; g.fillRect(272, 0, 240, 256);
  const N = 92;
  for (let i = 0; i < N; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 96, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = 15 + r() * 13;
    const b = Math.round(120 + 120 * (i / N) + r() * 15);
    g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.8);
    g.fillStyle = `rgb(${b},${b},${b})`;
    g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * 0.1, -l * 0.62, l, 0); g.quadraticCurveTo(-l * 0.1, l * 0.62, -l, 0); g.fill();
    g.strokeStyle = `rgba(255,255,255,0.35)`; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l * 0.8, 0); g.stroke();
    g.restore();
  }
  // Kolor pod przezroczystymi pikselami: bez ciemnych obwódek w mniejszych mipmapach.
  const im = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < im.data.length; i += 4) if (im.data[i + 3] < 128) { im.data[i] = im.data[i + 1] = im.data[i + 2] = 150; im.data[i + 3] = 0; } else im.data[i + 3] = 255;
  g.putImageData(im, 0, 0);
  leaves = new THREE.CanvasTexture(c);
  leaves.colorSpace = THREE.SRGBColorSpace; leaves.anisotropy = 2;
  return leaves;
}

/** Karty z liśćmi rozrzucone po kuli; normalne od środka korony, więc korona cieniuje się miękko jak chmura. */
function fluff(b: Build, c: V3, rad: number, n: number, size: number, r: () => number, y0: number, y1: number, lo = 0.5, hi = 1.25) {
  const mid = V(0, (y0 + y1) / 2, 0);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, th = i * 2.399963, y = 1 - 1.75 * u, k = Math.sqrt(Math.max(0, 1 - y * y));
    const dir = V(Math.cos(th) * k, y, Math.sin(th) * k), q = new THREE.PlaneGeometry(size, size);
    const face = dir.clone().add(V((r() - 0.5) * 1.5, (r() - 0.5) * 1.2, (r() - 0.5) * 1.5)).normalize();
    q.rotateZ(r() * 6.28).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), face));
    const at = c.clone().addScaledVector(dir, rad * (0.8 + r() * 0.25));
    q.translate(at.x, at.y, at.z);
    const shade = (lo + (hi - lo) * Math.max(0, Math.min(1, (at.y - y0) / (y1 - y0)))) * (0.86 + r() * 0.28);
    b.add(q, () => new THREE.Color(shade, shade, shade), 1, true, p => p.clone().sub(mid).normalize().add(p.clone().sub(c).normalize()).add(V(0, 0.9, 0)));
  }
}

const barkCol = (lo: number, hi: number, h: number) => (p: V3) => mixC(lo, hi, 0.25 + 0.6 * Math.abs(Math.sin(Math.atan2(p.z, p.x) * 4 + p.y * 1.5)) + (p.y / h) * 0.15);

/** Pień z lekkim wygięciem i rozszerzonymi korzeniami. */
function trunk(h: number, r0: number, r1: number, bendX: number) {
  const g = new THREE.CylinderGeometry(1, 1, h, 9, 7).translate(0, h / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i) / h, a = Math.atan2(p.getZ(i), p.getX(i));
    const r = (r0 + (r1 - r0) * y) * (1 + Math.exp(-y * 14) * (0.7 + 0.35 * Math.sin(a * 5)));
    p.setX(i, p.getX(i) * r + bendX * y * y); p.setZ(i, p.getZ(i) * r);
  }
  g.computeVertexNormals();
  return g;
}

function pine(seed: number, snow: boolean) {
  const b = new Build(), r = rng(seed), H = 4.6 + r() * 0.8, L = 8, S = 13;
  b.add(trunk(H * 0.9, 0.17, 0.05, 0), barkCol(0x3a2617, 0x7a5232, H));
  const dark = snow ? 0x17352c : 0x143a20, light = snow ? 0x4d8a6c : 0x5fa348, white = new THREE.Color(0.93, 0.96, 1.02);
  for (let l = 0; l < L; l++) {
    const t = l / (L - 1), y = 0.75 + t * (H - 1.35), R = 1.5 * (1 - t) ** 0.85 + 0.24, h = 0.95 - t * 0.3, off = r() * 6;
    const ring = Array.from({ length: S * 2 }, (_, i) => {
      const a = off + (i / (S * 2)) * Math.PI * 2, tip = i % 2 === 0, q = tip ? R * (0.88 + r() * 0.24) : R * 0.62;
      return { out: V(Math.cos(a) * q, y - (tip ? 0.2 + r() * 0.12 : 0.02), Math.sin(a) * q), mid: V(Math.cos(a) * R * 0.44, y + h * 0.5, Math.sin(a) * R * 0.44), n: V(Math.cos(a), 0.95, Math.sin(a)).normalize(), tip };
    });
    const top = V(0, y + h, 0), up = V(0, 1, 0), k = 0.72 + t * 0.45;
    const cTop = snow ? white.clone() : mixC(dark, light, 0.25).multiplyScalar(k), cMid = snow ? white.clone().multiplyScalar(0.95) : mixC(dark, light, 0.45).multiplyScalar(k);
    const cOut = (tip: boolean) => tip ? (snow && r() < 0.55 ? white.clone().multiplyScalar(0.9) : mixC(dark, light, 0.95).multiplyScalar(k)) : mixC(dark, light, 0.1).multiplyScalar(k);
    const cu = new THREE.Color(dark).multiplyScalar(0.45), under = V(0, y + 0.12, 0);
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], a = cOut(p.tip), c = cOut(q.tip);
      b.tri([top, q.mid, p.mid], [up, q.n, p.n], [cTop, cMid, cMid], snow ? 0 : 1);
      b.tri([p.mid, q.mid, q.out], [p.n, q.n, q.n], [cMid, cMid, c], snow ? 0 : 1);
      b.tri([p.mid, q.out, p.out], [p.n, q.n, p.n], [cMid, c, a], snow ? 0 : 1);
      b.tri([under, p.out, q.out], [V(0, -1, 0), V(0, -1, 0), V(0, -1, 0)], [cu, cu, cu]);
    });
  }
  return b.geo();
}

function leafy(seed: number, cards: number) {
  const b = new Build(), r = rng(seed), bend = (r() - 0.5) * 0.5, H = 2.5;
  b.add(trunk(H, 0.2, 0.11, bend), barkCol(0x3b2819, 0x86603c, H));
  const blobs: [V3, number][] = [[V(bend, 3.35, 0), 1.05]];
  for (let i = 0; i < 5; i++) {
    const a = i * 1.256 + r() * 0.6, d = 0.75 + r() * 0.3;
    blobs.push([V(bend + Math.cos(a) * d, 2.75 + r() * 0.75, Math.sin(a) * d), 0.7 + r() * 0.2]);
    const from = V(bend * 0.4, 1.55 + r() * 0.4, 0), dir = blobs[i + 1][0].clone().sub(from), g = new THREE.CylinderGeometry(0.03, 0.075, dir.length(), 5).translate(0, dir.length() / 2, 0);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize())).translate(from.x, from.y, from.z);
    b.add(g, 0x55391f);
  }
  for (const [c, R] of blobs) {
    b.add(new THREE.IcosahedronGeometry(R * 0.82, 1).translate(c.x, c.y, c.z), p => new THREE.Color().setScalar(0.3 + 0.32 * Math.max(0, (p.y - 2) / 2.4)), 1);
    fluff(b, c, R, cards, R * 1.15, r, 1.9, 4.4);
  }
  return b.geo();
}

function birch(seed: number, cards: number) {
  const b = new Build(), r = rng(seed), H = 4.3, bend = (r() - 0.5) * 0.5;
  const g = new THREE.CylinderGeometry(1, 1, H, 8, 30).translate(0, H / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / H, q = 0.12 * (1 - y * 0.65) * (1 + Math.exp(-y * 16) * 0.8); p.setX(i, p.getX(i) * q + bend * y * y); p.setZ(i, p.getZ(i) * q); }
  g.computeVertexNormals();
  b.add(g, q => {
    const a = Math.atan2(q.z, q.x), row = Math.round(q.y / H * 30), m = Math.sin(row * 12.9898 + seed) * 43758.5;
    const mark = (m - Math.floor(m)) > 0.62 && Math.sin(a * 1.5 + row * 2.3) > 0.1;
    return mark || q.y < 0.3 ? new THREE.Color(0x2c2826) : mixC(0xd9d6cc, 0xffffff, 0.5 + 0.5 * Math.sin(a));
  });
  for (let i = 0; i < 8; i++) {
    const t = i / 7, a = i * 2.4 + r(), d = 0.62 * Math.sin(Math.PI * (0.18 + t * 0.8)) + 0.1, c = V(bend * 0.6 + Math.cos(a) * d, 2.05 + t * 2.5, Math.sin(a) * d), R = 0.5 + 0.2 * Math.sin(Math.PI * t);
    b.add(new THREE.IcosahedronGeometry(R * 0.7, 1).scale(1, 1.2, 1).translate(c.x, c.y, c.z), q => new THREE.Color().setScalar(0.42 + 0.35 * Math.max(0, (q.y - 1.8) / 3)), 1);
    fluff(b, c, R, Math.round(cards * 0.8), R * 1.15, r, 1.6, 5.1, 0.7, 1.35);
  }
  return b.geo();
}

/** Wierzba płacząca: niski, gruby pień i kaskady witek aż do trawy. */
function willow(seed: number, cards: number) {
  const b = new Build(), r = rng(seed), bend = (r() - 0.5) * 0.7, H = 2.3;
  b.add(trunk(H, 0.32, 0.2, bend), barkCol(0x3a2c1e, 0x8a7050, H));
  const blobs: [V3, number][] = [[V(bend, 3.35, 0), 1.0]];
  for (let i = 0; i < 6; i++) { const a = i * 1.047 + r() * 0.5; blobs.push([V(bend + Math.cos(a) * 1.05, 2.95 + r() * 0.35, Math.sin(a) * 1.05), 0.72]); }
  for (const [c, R] of blobs) {
    b.add(new THREE.IcosahedronGeometry(R * 0.85, 1).translate(c.x, c.y, c.z), p => new THREE.Color().setScalar(0.4 + 0.35 * Math.max(0, (p.y - 2.3) / 1.8)), 1);
    fluff(b, c, R, Math.round(cards * 0.6), R * 1.1, r, 2.2, 4.3, 0.65, 1.25);
  }
  for (let i = 0; i < 120; i++) {   // witki: wąskie wstęgi, które wyginają się na zewnątrz i opadają
    const a = i * 2.399963, R = 0.75 + r() * 1.05, L = 1.6 + r() * 1.5, S = 5;
    const top = V(bend + Math.cos(a) * R, 3.5 - R * 0.3 + r() * 0.3, Math.sin(a) * R), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), n = out.clone().add(V(0, 0.8, 0)).normalize();
    const at = (t: number, w: number) => top.clone().addScaledVector(out, 0.55 * Math.sin(t * 1.9)).addScaledVector(side, w * 0.075 * (1 - t * 0.75)).setY(Math.max(0.25, top.y - L * t ** 1.25));
    const c = (v: number) => new THREE.Color().setScalar((0.62 + 0.5 * v) * (0.82 + (i % 5) * 0.08));
    for (let k = 0; k < S; k++) {
      const t = k / S, u = (k + 1) / S;
      b.tri([at(t, -1), at(t, 1), at(u, 1)], [n, n, n], [c(t), c(t), c(u)], 1);
      b.tri([at(t, -1), at(u, 1), at(u, -1)], [n, n, n], [c(t), c(u), c(u)], 1);
    }
  }
  return b.geo();
}

/** Lipa, która pochyla się nad drogą: korona wisi dx metrów od pnia i wysoko, żeby nie zasłaniała gońca. Kolor liści wypalony na stałe. */
export function shadeTree(seed: number, dx: number, crown: number) {
  const g = leafy(seed, 9), p = g.attributes.position, c = g.attributes.color, t = g.attributes.aTint, tint = new THREE.Color(crown);
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), k = Math.min(1, Math.max(0, y / 3)), s = k * k * (3 - 2 * k);
    p.setXYZ(i, p.getX(i) * 1.5 + dx * s, y * 1.5 + 1.9 * s, p.getZ(i) * 1.55);
    if (t.getX(i) > 0.5) c.setXYZ(i, c.getX(i) * tint.r * 1.25, c.getY(i) * tint.g * 1.25, c.getZ(i) * tint.b * 1.25);
  }
  return g;
}

/** Drzewo danego gatunku; detail: ile kart liści na kłąb korony (mniej na słabszej karcie). */
export function treeGeometry(kind: TreeKind, seed: number, detail: number) {
  return kind === 'pine' || kind === 'snowpine' ? pine(seed, kind === 'snowpine') : kind === 'birch' ? birch(seed, detail) : kind === 'willow' ? willow(seed, detail) : leafy(seed, detail);
}

/** Kępa trawy: zagięte źdźbła, u dołu w kolorze ziemi, u góry jaśniejsze. */
export function tuftGeometry(base: number, tip: number, h: number, blades: number, seed: number) {
  const b = new Build(), r = rng(seed), up = V(0, 1, 0.15).normalize(), c0 = new THREE.Color(base).multiplyScalar(0.62), c1 = mixC(base, tip, 0.55), c2 = new THREE.Color(tip);
  for (let i = 0; i < blades; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.24, x = Math.cos(a) * d, z = Math.sin(a) * d, H = h * (0.6 + r() * 0.6), w = 0.016 + r() * 0.012, f = r() * 6.28;
    const s = V(Math.cos(f) * w, 0, Math.sin(f) * w), lean = V(Math.cos(a) * H * (0.25 + r() * 0.35), 0, Math.sin(a) * H * (0.25 + r() * 0.35));
    const o = V(x, -0.04, z), m = o.clone().addScaledVector(lean, 0.35).setY(H * 0.55), t = o.clone().add(lean).setY(H);
    const A = o.clone().sub(s), B = o.clone().add(s), C = m.clone().addScaledVector(s, -0.75), D = m.clone().addScaledVector(s, 0.75), n = [up, up, up];
    b.tri([A, B, D], n, [c0, c0, c1]); b.tri([A, D, C], n, [c0, c1, c1]); b.tri([C, D, t], n, [c1, c1, c2]);
  }
  return b.geo();
}

/** Paproć: wachlarz zagiętych pierzastych liści. */
function fernPlant(seed: number) {
  const b = new Build(), r = rng(seed), lo = new THREE.Color(0x1d4a22), hi = new THREE.Color(0x7fc255);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28 + r() * 0.4, L = 0.65 + r() * 0.3, dir = V(Math.cos(a), 0, Math.sin(a)), side = V(-dir.z, 0, dir.x);
    const at = (t: number) => dir.clone().multiplyScalar(L * t).setY(0.62 * Math.sin(t * 2.1) * (0.8 + L * 0.3));
    for (let k = 0; k < 8; k++) {
      const t = 0.12 + (k / 8) * 0.86, p = at(t), q = at(t + 0.075), w = 0.2 * Math.sin(Math.PI * (t * 0.82 + 0.16)), c = lo.clone().lerp(hi, 0.25 + t * 0.7), n = V(dir.x * 0.3, 1, dir.z * 0.3).normalize();
      for (const s of [-1, 1]) { const tip = p.clone().lerp(q, 1.1).addScaledVector(side, s * w); tip.y -= w * 0.35; b.tri([p, q, tip], [n, n, n], [c, c, c.clone().multiplyScalar(1.25)]); }
    }
  }
  return b.geo();
}

function stones(seed: number, moss: number) {
  const b = new Build(), r = rng(seed);
  for (let i = 0; i < 3; i++) {
    const s = i ? 0.14 + r() * 0.12 : 0.34, a = i * 2.2 + r();
    b.add(lumpy(new THREE.IcosahedronGeometry(s, 2), 0.22, seed + i * 3, 5 / s * 0.6).scale(1.15, 0.72, 1).translate(i ? Math.cos(a) * 0.42 : 0, s * 0.35, i ? Math.sin(a) * 0.36 : 0),
      (p, n) => mixC(0x5c5d62, 0xb3b1ac, 0.35 + n.y * 0.4).lerp(new THREE.Color(moss), Math.max(0, n.y - 0.35) * 1.3 * (0.5 + 0.5 * Math.sin(p.x * 17 + p.z * 13))));
  }
  return b.geo();
}

function mushrooms(seed: number) {
  const b = new Build(), r = rng(seed);
  for (let i = 0; i < 3; i++) {
    const s = [1, 0.66, 0.45][i], a = i * 2.3 + 0.4, x = i ? Math.cos(a) * 0.26 : 0, z = i ? Math.sin(a) * 0.24 : 0;
    const prof = [[0.075, 0], [0.055, 0.12], [0.05, 0.27], [0.085, 0.28]].map(([u, v]) => new THREE.Vector2(u * s, v * s));
    b.add(new THREE.LatheGeometry(prof, 9).translate(x, 0, z), 0xf3ead2);
    b.add(new THREE.LatheGeometry([[0.23, 0.25], [0.245, 0.29], [0.2, 0.39], [0.11, 0.455], [0, 0.475]].map(([u, v]) => new THREE.Vector2(u * s, v * s)), 14).translate(x, 0, z), p => mixC(0xa81a14, 0xf0402c, (p.y / s - 0.22) * 4));
    b.add(new THREE.CylinderGeometry(0.23 * s, 0.05 * s, 0.03 * s, 12).translate(x, 0.255 * s, z), 0xd9c7a4);
    for (let k = 0; k < 7; k++) {
      const e = k ? 0.5 + r() * 0.75 : 0.1, f = k * 1.05 + r() * 0.4, R = 0.24 * s;
      b.add(new THREE.SphereGeometry(0.028 * s * (0.8 + r() * 0.5), 6, 4).translate(x + Math.sin(e) * Math.cos(f) * R, 0.27 * s + Math.cos(e) * 0.205 * s, z + Math.sin(e) * Math.sin(f) * R), 0xfffaf0);
    }
  }
  return b.geo();
}

function flowers(seed: number) {
  const b = new Build(), r = rng(seed), stem = new THREE.Color(0x2f6a2a), stem2 = new THREE.Color(0x64a840), up = V(0, 1, 0.2).normalize();
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4 + r(), d = 0.08 + r() * 0.3, H = 0.3 + r() * 0.24, x = Math.cos(a) * d, z = Math.sin(a) * d, o = V(x * 0.6, -0.03, z * 0.6), t = V(x, H, z);
    b.tri([o.clone().add(V(-0.012, 0, 0)), o.clone().add(V(0.012, 0, 0)), t], [up, up, up], [stem, stem, stem2]);
    b.tri([o, o.clone().add(V(0.05, 0.02, 0.03)), o.clone().add(V(x * 0.8 + 0.09, H * 0.5, z * 0.8 + 0.05))], [up, up, up], [stem, stem, stem2]);
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.55 + r() * 0.3, 0, (r() - 0.5) * 0.7)), n = V(0, 1, 0).applyQuaternion(tilt), R = 0.075 + r() * 0.03;
    for (let k = 0; k < 6; k++) {   // płatki: jaśniejsze na końcach
      const q = (j: number, e: number, y = 0) => V(Math.cos(j) * R * e, y, Math.sin(j) * R * e).applyQuaternion(tilt).add(t), f = k * 1.047, w = new THREE.Color(1.15, 1.15, 1.15), m = new THREE.Color(0.72, 0.72, 0.72);
      b.tri([t, q(f + 0.42, 0.72, 0.012), q(f, 1.1, 0.02)], [n, n, n], [m, w, w], 1); b.tri([t, q(f, 1.1, 0.02), q(f - 0.42, 0.72, 0.012)], [n, n, n], [m, w, w], 1);
    }
    b.add(new THREE.SphereGeometry(R * 0.32, 7, 5).scale(1, 0.6, 1).translate(t.x, t.y + 0.014, t.z), 0xffd040);
  }
  return b.geo();
}

function snowmound(seed: number) {
  const g = lumpy(new THREE.SphereGeometry(0.62, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.5, 0.62, 1.05), 0.16, seed, 3);
  return new Build().add(g, (p, n) => mixC(0xa9c2e2, 0xffffff, 0.2 + n.y * 0.9)).geo();
}

/** Ognisko: krąg kamieni, skrzyżowane polana i żar (płomień rysuje osobny shader). */
function firepit() {
  const b = new Build(), r = rng(9);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.28; b.add(lumpy(new THREE.IcosahedronGeometry(0.13 + r() * 0.05, 1), 0.2, i, 9).scale(1, 0.75, 1).translate(Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55), (_, n) => mixC(0x2c2624, 0x9a7a62, n.y * 0.7 + 0.2)); }
  for (let i = 0; i < 5; i++) b.add(new THREE.CylinderGeometry(0.05, 0.065, 0.8, 7).rotateZ(1.05).translate(0.18, 0.2, 0).rotateY(i * 1.256), p => mixC(0xff7a20, 0x2a1a10, Math.hypot(p.x, p.z) * 3 - 0.2));
  b.add(new THREE.CylinderGeometry(0.4, 0.46, 0.05, 12), p => mixC(0xffa030, 0x5a1a08, Math.hypot(p.x, p.z) * 2.2));
  return b.geo();
}

const straw = (p: V3, k = 26) => mixC(0xa87420, 0xffd96a, 0.5 + 0.38 * Math.sin(Math.atan2(p.z, p.x) * k + p.y * 3) + 0.12 * Math.sin(p.y * 40));
/** Snopek: związana w pasie wiązka zboża, u góry rozchylone kłosy. */
export function sheaf(b: Build, x: number, z: number, s: number, tilt = 0) {
  const prof = [[0.34, 0], [0.24, 0.35], [0.15, 0.62], [0.2, 0.8], [0.34, 1.12], [0.3, 1.2], [0, 1.22]].map(([u, v]) => new THREE.Vector2(u * s, v * s));
  b.add(new THREE.LatheGeometry(prof, 16).rotateX(tilt).translate(x, 0, z), p => straw(p.clone().sub(V(x, 0, z))));
  b.add(new THREE.TorusGeometry(0.17 * s, 0.035 * s, 6, 14).rotateX(Math.PI / 2 + tilt).translate(x, 0.62 * s, z + 0.62 * s * Math.sin(tilt)), 0xb3301f);
}
/** Kopka siana na żerdzi. */
export function rick(b: Build, s: number) {
  const prof = [[0.95, 0], [1.05, 0.3], [0.98, 0.8], [0.7, 1.35], [0.3, 1.8], [0.07, 2.0]].map(([u, v]) => new THREE.Vector2(u * s, v * s));
  b.add(lumpy(new THREE.LatheGeometry(prof, 22), 0.05, 4, 4 / s), p => straw(p, 34).multiplyScalar(0.72 + 0.16 * p.y / s));
  b.add(new THREE.CylinderGeometry(0.04 * s, 0.05 * s, 0.7 * s, 6).translate(0, 2.2 * s, 0), 0x6a4a2a);
}
function sheaves() { const b = new Build(); sheaf(b, 0, 0.12, 1, -0.12); sheaf(b, -0.34, -0.2, 0.95, 0.1); sheaf(b, 0.36, -0.18, 0.92, 0.1); return b.geo(); }

/** Trzciny z pałkami. */
function reeds(seed: number) {
  const b = new Build(), r = rng(seed), up = V(0, 1, 0.2).normalize(), c0 = new THREE.Color(0x4f6a2c), c1 = new THREE.Color(0xb8b65e);
  for (let i = 0; i < 15; i++) {
    const a = r() * 6.28, d = Math.sqrt(r()) * 0.42, H = 0.95 + r() * 0.75, o = V(Math.cos(a) * d, -0.3, Math.sin(a) * d), t = o.clone().add(V((r() - 0.5) * 0.35, H + 0.3, (r() - 0.5) * 0.35)), f = r() * 6.28, w = V(Math.cos(f) * 0.03, 0, Math.sin(f) * 0.03);
    b.tri([o.clone().sub(w), o.clone().add(w), t], [up, up, up], [c0, c0, c1]);
    if (i % 3 === 0) b.add(new THREE.CapsuleGeometry(0.042, 0.2, 3, 7).translate(t.x, t.y - 0.06, t.z), 0x5f3a1e);
  }
  return b.geo();
}

/** Skalna iglica z łachą śniegu. */
function crag(seed: number) {
  const b = new Build(), r = rng(seed + 5);
  for (let i = 0; i < 4; i++) {
    const h = [2.6, 1.7, 1.2, 0.8][i], a = i * 2.1 + r(), d = i ? 0.75 : 0;
    b.add(lumpy(new THREE.ConeGeometry(0.62 + h * 0.14, h, 7, 5), 0.16, seed + i * 2, 2.4).rotateY(r() * 6).translate(Math.cos(a) * d, h / 2 - 0.2, Math.sin(a) * d),
      (p, n) => mixC(0x4c525e, 0xa9abb0, 0.4 + n.x * 0.25 + 0.2 * Math.sin(p.y * 9 + p.x * 4)).lerp(new THREE.Color(0xf2f7ff), Math.max(0, Math.min(1, (n.y - 0.2) * 1.8 + (p.y / h - 0.55)))));
  }
  return b.geo();
}

export function decoGeometry(d: Deco, seed: number): THREE.BufferGeometry {
  switch (d) {
    case 'flowers': return flowers(seed);
    case 'mushrooms': return mushrooms(seed);
    case 'stones': return stones(seed, 0x5c8a3a);
    case 'snowstones': return stones(seed, 0xf4f8ff);
    case 'snowmounds': return snowmound(seed);
    case 'ferns': return fernPlant(seed);
    case 'fires': return firepit();
    case 'reeds': return reeds(seed);
    case 'sheaves': return sheaves();
    case 'crags': return crag(seed);
  }
}
/** Kolory instancji ozdób (płatki); reszta bez przebarwienia. */
export const DECO_TINT: Partial<Record<Deco, number[]>> = { flowers: [0xff6aa8, 0xffd83a, 0xffffff, 0xa67cff, 0xff8a3a, 0x5aa8ff] };
