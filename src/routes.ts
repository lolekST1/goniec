// Trasy gońca: kolejne odcinki szlaku z kampanii Ostoi. Czyste dane, bez Three.js.
import type { LocId } from './locations.ts';

export type RouteId = 'wierzbnica' | 'glusza' | 'jezierzysko' | 'lany' | 'kamieniec';
export type ZoneKind = 'flood' | 'noon' | 'house';   // wodnik, południca, domowik

export interface Route {
  id: RouteId; loc: LocId; name: string;
  intro: string;                 // ekran tytułowy
  to: string; past: string;      // licznik: „do Jezierzyska”, po dobiegnięciu „za Jezierzyskiem”
  arrive: string; done: string;  // napis na mecie i zdanie na ekranie wyniku
  goal: number;
  boost: number;                 // o ile m/s szybciej, niż podaje tuning.ts
  gap: number; regain: number;   // odstęp od zimy i tempo jego odzyskiwania
  leszy: number;                 // szansa, że rozstaj należy do leszego (0 = nie ma go tu)
  pairs: number;                 // szansa, że głazy zajmą dwa tory naraz (rośnie z dystansem)
  mix: { log: number; branch: number; stream: number; roller: number; side: number };   // wagi przeszkód
  zones: Partial<Record<ZoneKind, number>>;   // szansa na odcinku
}

// Od najłatwiejszej do najtrudniejszej: numer trasy to liczba jagód trudności w menu. Kolejności pilnuje npm test.
export const ROUTES: Route[] = [
  {
    id: 'wierzbnica', loc: 'wierzbnica', name: 'Wierzbnica',
    intro: 'Szlak zaczyna się przy brodzie pod wierzbami. Do sakwy gońca wprosił się domowik i podbiera z niej jagody, dopóki nie dostanie swojej miski przy kapliczce.',
    to: 'do Borowej Głuszy', past: 'za Borową Głuszą', arrive: 'Borowa Głusza!',
    done: 'W Borowej Głuszy ktoś już rozpalił ogień i czeka na wóz.',
    goal: 1000, boost: -1.2, gap: 34, regain: 1.2, leszy: 0, pairs: 0,
    mix: { log: 0.24, branch: 0.16, stream: 0.2, roller: 0, side: 0.4 }, zones: { house: 0.8 },
  },
  {
    id: 'glusza', loc: 'glusza', name: 'Borowa Głusza',
    intro: 'Zanim wóz ruszy do Jezierzyska, ktoś musi pobiec przodem przez bór, w którym leszy myli drogi. Zima już ruszyła za nim.',
    to: 'do Jezierzyska', past: 'za Jezierzyskiem', arrive: 'Jezierzysko!',
    done: 'W Jezierzysku już wiedzą, że wóz jest w drodze.',
    goal: 1500, boost: -0.4, gap: 30, regain: 1, leszy: 0.25, pairs: 0.3,
    mix: { log: 0.2, branch: 0.18, stream: 0.12, roller: 0, side: 0.5 }, zones: {},
  },
  {
    id: 'jezierzysko', loc: 'jezioro', name: 'Jezierzysko',
    intro: 'Droga do Złotych Łanów biegnie groblą przez jezioro, które ma swojego gospodarza. Gdy wodnik podniesie wodę, zostają same kładki, a i one długo nie wytrzymają.',
    to: 'do Złotych Łanów', past: 'za Złotymi Łanami', arrive: 'Złote Łany!',
    done: 'W Złotych Łanach czekają na wóz i na młynarza, który z nim jedzie.',
    goal: 1500, boost: 0.2, gap: 30, regain: 0.95, leszy: 0, pairs: 0.35,
    mix: { log: 0.16, branch: 0.16, stream: 0.24, roller: 0, side: 0.44 }, zones: { flood: 0.75 },
  },
  {
    id: 'lany', loc: 'lany', name: 'Złote Łany',
    intro: 'Między łanami nie ma gdzie się schować, a w samo południe nad zbożem krąży południca. Goniec, który chce dobiec do Kamieńca, biegnie wtedy od cienia do cienia.',
    to: 'do Kamieńca', past: 'za Kamieńcem', arrive: 'Kamieniec!',
    done: 'W Kamieńcu odgarniają już miejsce pod pierwszą chatę.',
    goal: 1600, boost: 1, gap: 26, regain: 0.75, leszy: 0, pairs: 0.35,
    mix: { log: 0.24, branch: 0.22, stream: 0.04, roller: 0, side: 0.5 }, zones: { noon: 0.75 },
  },
  {
    id: 'kamieniec', loc: 'kamieniec', name: 'Kamieniec',
    intro: 'Ostatni odcinek prowadzi w góry, gdzie zima przychodzi wcześniej, niż się jej spodziewasz. Ze zboczy toczą się głazy, a duchy z całego szlaku czekają tu razem.',
    to: 'na grzbiet', past: 'za grzbietem', arrive: 'Grzbiet!',
    done: 'Dalej nie ma już dokąd biec, więc goniec rozpala ogień, po którym wóz trafi na miejsce.',
    goal: 1800, boost: 1.4, gap: 25, regain: 0.65, leszy: 0.35, pairs: 0.4,
    mix: { log: 0.16, branch: 0.16, stream: 0.08, roller: 0.24, side: 0.36 }, zones: { flood: 0.3, noon: 0.25, house: 0.2 },
  },
];
export const routeById = (id: string) => ROUTES.find(r => r.id === id) ?? ROUTES[0];

/** Tyle pierwszych tras jest otwartych od razu (łatwa Wierzbnica i Głusza). */
export const OPEN_AT_START = 2;
/** Następna trasa otwiera się po dobiegnięciu do celu albo po tylu metrach łącznie na poprzedniej. */
export const OPEN_BY_METERS = 3000;
