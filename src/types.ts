// Wspólne typy gry. Bez zależności, żeby logika dała się testować samym Node.

export type Dir = 'fwd' | 'side' | 'back';
export type Kind = 'adult' | 'child';
export type Leg = 'L' | 'R';
export type Sex = 'f' | 'm';
/** Płeć z profilu; stare profile bez pola: imię na -a = kobieta/dziewczynka (Ania, Zuzia), reszta = mężczyzna/chłopiec. */
export const sexOf = (p: { sex?: Sex; name: string }): Sex => p.sex ?? (/a$/i.test(p.name.trim()) ? 'f' : 'm');
export const legOf = (p: { leg?: Leg }): Leg => p.leg ?? 'L';
export const legName = (l: Leg) => (l === 'L' ? 'lewej' : 'prawej');

export interface Moves { fwd: boolean; side: boolean; back: boolean }

/** Wygląd postaci (kolor stroju to Profile.color). Opcje i nazwy w look.ts. */
export type Hair = 'short' | 'long' | 'braid' | 'bun' | 'none';
export type HeadWear = 'none' | 'wreath' | 'cap' | 'band';
export type Outfit = 'tunic' | 'dress';
export type SuitId = 'none' | 'grom' | 'wilk' | 'leszy' | 'smok' | 'zar';
export interface Look { skin: number; hair: Hair; hairColor: number; head: HeadWear; outfit: Outfit; beard: boolean; suit: SuitId }

/** Statystyki jednego dnia (albo jednej sesji) gracza. */
export interface DayStats {
  m: number;      // przebiegnięte metry
  steps: number;
  fwd: number;    // uniesienia kolana
  side: number;   // nogi w bok
  back: number;   // nogi w tył
  coins: number;
  sec: number;    // czas ruchu w sekundach
}

export interface Profile {
  id: string;
  name: string;
  kind: Kind;
  sex?: Sex;          // płeć (brak = zgadnięta z imienia, sexOf); z wiekiem wybiera model postaci 3D
  color: string;
  moves: Moves;       // które ruchy gra ma od tej osoby wymagać (np. bez nóg w tył)
  speed: number;      // mnożnik prędkości: marsz dziecka i bieg dorosłego dają podobną zabawę
  look?: Partial<Look>; // wygląd postaci (brak = domyślny, patrz lookOf w look.ts)
  knees?: boolean;    // „chroń kolana”: zabawy z przysiadem w łagodnej wersji (lekkie ugięcie, bez podskoków), patrz twist.ts Hop
  leg?: Leg;          // noga z czujnikiem (brak = lewa): po tej stronie ścieżka z monetami i ruchy postaci
  xp: number;
  best: number;       // najdłuższy bieg w metrach
  totalM: number;
  days: Record<string, DayStats>;
  questsDone: string[];  // dni (YYYY-MM-DD) z wykonanym zadaniem dnia
  badges: string[];
  updatedAt?: number;    // przy łączeniu kopii zapisu wygrywa nowsza wersja osoby
  juggleBest?: number;   // rekord podbijania piłki kolanem (podbicia z rzędu)
  ferns?: number;        // znalezione kwiaty paproci
  quest?: number;        // Wyprawa: tyle rozdziałów fabuły ukończonych (quest.ts STORY)
}

export interface Save {
  version: 1;
  profiles: Profile[];
  devices: Record<string, string>;  // czujnik -> ostatnio przypisany profil
  savedAt?: number;                 // czas ostatniego zapisu (serwer pilnuje, by nie nadpisać nowszej wersji)
  deleted?: string[];               // id usuniętych profili (żeby nie wróciły z innej kopii)
}

export type SensorEvent =
  | { t: 'step'; cad: number; dev: string }
  | { t: 'lift'; dir: Dir; ms: number; dev: string }
  | { t: 'lift_end'; dir: Dir; ms: number; dev: string }
  | { t: 'ang'; a: number; f: number; s: number; k?: number; m?: number; dev: string }   // k: z kamery, m: wyższa z obu nóg (wymach = 1 krok)
  | { t: 'cal'; dev: string }
  | { t: 'axis'; dev: string }
  | { t: 'pose'; p: (number | null)[]; r: number; dev: string }   // kamera: 13 punktów szkieletu (body.ts), r = szer./wys. klatki
  | { t: 'ring'; f: number; dev: string };   // obręcz (firmware/ring): siła w kg, + ściskanie, − rozciąganie

export const emptyDay = (): DayStats => ({ m: 0, steps: 0, fwd: 0, side: 0, back: 0, coins: 0, sec: 0 });
