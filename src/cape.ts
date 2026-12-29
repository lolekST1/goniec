// Peleryna stroju bohatera: płat tkaniny z fałdami, który faluje w biegu i opada na postoju.
import * as THREE from 'three';
import { rim } from './shade.ts';

const NX = 14, NY = 13;
/** Wysokość rzędu 0..1; trzy ostatnie rzędy to brzeg tkaniny i równa lamówka. */
const row = (y: number) => (y <= NY - 2 ? (y / (NY - 2)) * 0.945 : y === NY - 1 ? 0.95 : 1);

export class Cape {
  mesh: THREE.Mesh;
  private w: number; private l: number;

  /** w, l: szerokość przy barkach i długość; zaczep w (0, 0, 0), tkanina opada w -y, za plecami (-z). */
  constructor(w: number, l: number, color: number, accent: number) {
    this.w = w; this.l = l;
    const g = new THREE.PlaneGeometry(1, 1, NX, NY), n = g.attributes.position.count, col = new Float32Array(n * 3);
    const base = new THREE.Color(color), edge = new THREE.Color(accent), c = new THREE.Color();
    for (let i = 0; i < n; i++) {   // ciemniej w fałdach, przy rąbku lamówka
      const x = i % (NX + 1), y = Math.floor(i / (NX + 1));
      c.copy(y >= NY - 1 ? edge : base).multiplyScalar(y >= NY - 1 ? 1 : (x % 2 ? 1 : 0.72) * (0.8 + 0.2 * y / NY)).toArray(col, i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.mesh = new THREE.Mesh(g, rim(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    this.mesh.frustumCulled = false;
    this.wave(0, 0);
  }

  /** wind: 0 = zwisa, 1 = pełny bieg. */
  wave(t: number, wind: number) {
    const p = this.mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = (i % (NX + 1)) / NX - 0.5, v = row(Math.floor(i / (NX + 1)));
      const fold = Math.cos(u * NX * Math.PI) * 0.018 * (0.1 + 1.2 * v), a = 0.10 + 0.85 * wind;                  // a: kąt uniesienia
      const flap = Math.sin(t * (2 + 7 * wind) - v * 5 + u * 3) * (0.012 + 0.05 * wind) * v;
      const len = v * this.l, out = 0.06 * v + Math.sin(a) * len * (0.35 + 0.65 * v) + flap;
      p.setXYZ(i, u * this.w * (1 + 0.55 * v), -len * (1 - 0.32 * wind * v) + 0.02 * Math.cos(u * 9) * v, -out + fold + 0.55 * u * u * this.w * (1 - v));
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}
