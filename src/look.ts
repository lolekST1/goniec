// Personalizacja postaci: dostępne opcje wyglądu z polskimi nazwami. Czyste dane, bez Three.js.
import type { Hair, HeadWear, Look, Outfit, Profile, SuitId } from './types.ts';
import { sexOf } from './types.ts';

export const SKINS: [number, string][] = [[0xf6dfc0, 'jasna'], [0xf3d0a8, 'ciepła'], [0xd9a878, 'śniada'], [0xa8714a, 'brązowa'], [0x6e4428, 'ciemna']];
export const HAIR_COLORS: [number, string][] = [[0x5a3a1e, 'brązowe'], [0x2a1a10, 'czarne'], [0xe8c878, 'blond'], [0xb8562a, 'rude'], [0xd8d4cc, 'siwe']];
export const HAIRS: [Hair, string][] = [['short', 'Krótkie'], ['long', 'Długie'], ['braid', 'Warkocz'], ['bun', 'Kok'], ['none', 'Brak']];
export const HEADS: [HeadWear, string][] = [['none', 'Nic'], ['wreath', 'Wianek'], ['cap', 'Czapka'], ['band', 'Opaska']];
export const OUTFITS: [Outfit, string][] = [['tunic', 'Tunika'], ['dress', 'Suknia']];

export const DEFAULT_LOOK: Look = { skin: SKINS[1][0], hair: 'short', hairColor: HAIR_COLORS[0][0], head: 'none', outfit: 'tunic', beard: false, suit: 'none' };

// ---------- stroje bohaterów: własne postacie z klimatu Ostoi, zdobywane za odznaki i poziomy ----------
export type SuitHead = 'crest' | 'ears' | 'antlers' | 'horns' | 'feathers';
export type Emblem = 'bolt' | 'moon' | 'leaf' | 'gem' | 'flame';
export interface Suit {
  id: Exclude<SuitId, 'none'>; name: string;
  unlock: { badge: string } | { level: number }; how: string;
  body: number; legs: number; cape: number; accent: number; mask: number;
  head: SuitHead; emblem: Emblem;
}
export const SUITS: Suit[] = [
  { id: 'grom', name: 'Gromowładny', unlock: { level: 3 }, how: 'osiągnij poziom 3',
    body: 0x1f3a8a, legs: 0x14245a, cape: 0xc8281e, accent: 0xffd23f, mask: 0x14245a, head: 'crest', emblem: 'bolt' },
  { id: 'wilk', name: 'Wilczy Strażnik', unlock: { badge: 'streak7' }, how: 'ruszaj się 7 dni z rzędu',
    body: 0x5a6270, legs: 0x2e333b, cape: 0x2e333b, accent: 0xd8dde6, mask: 0x2e333b, head: 'ears', emblem: 'moon' },
  { id: 'leszy', name: 'Leśny Strażnik', unlock: { badge: 'km10' }, how: 'przebiegnij razem 10 km',
    body: 0x2f6b34, legs: 0x4a3423, cape: 0x3f8a3a, accent: 0xc8e06a, mask: 0x1f4a2a, head: 'antlers', emblem: 'leaf' },
  { id: 'smok', name: 'Smoczy Rycerz', unlock: { badge: 'juggle25' }, how: 'podbij piłkę 25 razy z rzędu',
    body: 0x5a2a8a, legs: 0x2a1450, cape: 0x3a1a6a, accent: 0x6be3d4, mask: 0x2a1450, head: 'horns', emblem: 'gem' },
  { id: 'zar', name: 'Żar-Ptak', unlock: { badge: 'fern' }, how: 'znajdź kwiat paproci w Noc Kupały',
    body: 0xe0601e, legs: 0x8a2a10, cape: 0xffb02e, accent: 0xfff07a, mask: 0xc8281e, head: 'feathers', emblem: 'flame' },
];
export const suitById = (id: SuitId) => SUITS.find(s => s.id === id) ?? null;

/** Model 3D postaci (public/models/<id>.glb) z wieku i płci. */
const MODELS = { adult: { m: 'biegacz', f: 'kobieta' }, child: { m: 'chlopiec', f: 'dziewczynka' } } as const;
export const modelOf = (p: Pick<Profile, 'kind' | 'sex' | 'name'>): string => MODELS[p.kind][sexOf(p)];

/** Pełny wygląd z profilu: brakujące pola (stare zapisy, nowe opcje) biorą wartości domyślne. */
export const lookOf = (p: { look?: Partial<Look> }): Look => ({ ...DEFAULT_LOOK, ...p.look });

export const hexCss = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
