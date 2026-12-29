// Wygląd z profilu na modelu 3D: które części modelu widać i w jakich kolorach. Części buduje tools/build_characters.py.
// Wybrane części łączymy w jedną siatkę (jedno rysowanie na postać), a kolory z profilu trafiają na wierzchołki; bez tekstur.
import * as THREE from 'three';
import { rim } from './shade.ts';
import { suitById } from './look.ts';
import type { Look } from './types.ts';

/** Zawieszenie peleryny (jednostki modelu, przód w +z), zapisane w GLB (extras węzła Rig). */
export interface Anchor { capeY: number; capeZ: number; capeW: number; capeL: number }

/** Kolory do wyboru; kolejność jak w tools/build_characters.py. Numer koloru siedzi w alfie wierzchołka (numer / 16). */
export const SLOTS = ['fix', 'outfit', 'skin', 'hair', 'pants', 'belt', 'brow', 'trim', 'mask'] as const;
export type LookColors = Record<(typeof SLOTS)[number], number>;
const PANTS = 0x54402f, BELT = 0x7a4a22, TRIM = 0xf3d48a;

export function lookColors(color: string, look: Look): LookColors {
  const s = suitById(look.suit);
  return {
    fix: 0xffffff, outfit: s?.body ?? new THREE.Color(color).getHex(), skin: look.skin, hair: look.hairColor, brow: look.hairColor,
    pants: s?.legs ?? PANTS, belt: s?.mask ?? BELT, trim: s?.accent ?? TRIM, mask: s?.mask ?? BELT,
  };
}

/** Części modelu dla wyglądu. Strój bohatera zastępuje nakrycie głowy; pod czapką włosy są gładkie, a kok się nie mieści. */
export function partsOf(look: Look): string[] {
  const suit = suitById(look.suit), head = suit ? 'none' : look.head, out = ['skin', 'face', 'torso', 'hands', 'belt', 'pants', 'boots'];
  out.push(look.outfit === 'dress' ? 'dress' : 'tunic');
  if (look.hair !== 'none') {
    out.push(head === 'cap' ? 'hair_tight' : look.hair === 'short' ? 'hair_short' : 'hair_crown');
    if (look.hair !== 'short' && !(look.hair === 'bun' && head === 'cap')) out.push(`hair_${look.hair}`);
  }
  if (look.beard) out.push('beard');
  if (head !== 'none') out.push(look.hair === 'short' && head !== 'cap' ? `${head}_short` : head);   // wianek i opaska leżą na włosach
  if (suit) out.push(`suit_${suit.head}`, `emblem_${suit.emblem}`, 'clasp');
  return out;
}

/** Jedna siatka z wybranych części w kolorach z profilu. */
export function mergeParts(parts: Map<string, THREE.BufferGeometry>, names: string[], colors: LookColors): THREE.BufferGeometry {
  const src = names.map(n => { const g = parts.get(n); if (!g?.index) throw new Error(`model bez części ${n}`); return g; });
  const count = src.reduce((s, g) => s + g.attributes.position.count, 0), tris = src.reduce((s, g) => s + g.index!.count, 0);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), col = new Float32Array(count * 3);
  const si = new Uint8Array(count * 4), sw = new Float32Array(count * 4), idx = new Uint32Array(tris);
  const pal = SLOTS.map(s => new THREE.Color(colors[s]));
  let v = 0, t = 0;
  for (const g of src) {
    const { position: p, normal: n, color: c, skinIndex: a, skinWeight: w } = g.attributes;
    for (let i = 0; i < g.index!.count; i++) idx[t++] = g.index!.getX(i) + v;
    for (let i = 0; i < p.count; i++, v++) {
      const k = pal[Math.round(c.getW(i) * 16)] ?? pal[0];
      pos.set([p.getX(i), p.getY(i), p.getZ(i)], v * 3);
      nor.set([n.getX(i), n.getY(i), n.getZ(i)], v * 3);
      col.set([c.getX(i) * k.r, c.getY(i) * k.g, c.getZ(i) * k.b], v * 3);
      si.set([a.getX(i), a.getY(i), a.getZ(i), a.getW(i)], v * 4);
      sw.set([w.getX(i), w.getY(i), w.getZ(i), w.getW(i)], v * 4);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return g;
}

let mat: THREE.MeshLambertMaterial | null = null;
/** Jeden materiał dla wszystkich postaci (Lambert: tani dla GPU w TV). */
export const lookMaterial = () => (mat ??= rim(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.24));
