// Lokacje: ten sam bieg w innej scenerii (kolory, drzewa, pogoda, ozdoby). Czyste dane, bez Three.js.
export type LocId = 'glusza' | 'las' | 'jesien' | 'zima' | 'kupala';
export type TreeKind = 'pine' | 'leafy' | 'birch' | 'snowpine';
export type Deco = 'flowers' | 'mushrooms' | 'stones' | 'snowstones' | 'snowmounds' | 'ferns' | 'fires';
export type Weather = 'pollen' | 'leaves' | 'snow' | 'fireflies';

export interface Location {
  id: LocId;
  name: string;
  tagline: string;
  sky: [number, number];          // góra nieba, horyzont (też kolor mgły)
  skyMid: number;                 // pas nieba nad horyzontem
  fog: [number, number];
  ground: [number, number, number];   // dwa odcienie podłoża i kolor łat (mech, sucha trawa, lód)
  grass: { n: number; tip: number; h: number };   // gęstość (1 = pełna), kolor czubków, wysokość źdźbeł (m)
  path: number; lane: number;
  hemi: [number, number, number]; // niebo, ziemia, natężenie
  sun: { color: number; intensity: number };
  fill: number;                   // światło od kamery, żeby plecy postaci nie były ciemne
  orb: 'sun' | 'moon';
  orbColor: number;
  orbAt: [number, number];        // azymut i wysokość w stopniach
  hills: [number, number];        // dalsze i bliższe wzgórza
  mountains: number; peaks: number; snowy?: boolean;   // góry na horyzoncie: kolor, wysokość 0..1, ośnieżone
  clouds: number; cloudLight: number; cloudShade: number;
  trees: TreeKind[];
  crowns: number[];               // kolory koron liściastych
  deco: Deco[];
  weather: Weather;
  weatherColors: number[];
  look: { exposure: number; bloom: number; rays: number; sat: number; vig: number; lift: number };   // obraz końcowy (gfx.ts)
  fern?: boolean;                 // kwiat paproci może się pojawić
  accent: string;                 // kolor napisów tej lokacji w menu
}

export const LOCATIONS: Location[] = [
  {
    // Borowa Głusza z Ostoi: sam bór, późna jesień, mgła między pniami. Zima idzie od tyłu.
    id: 'glusza', name: 'Borowa Głusza', tagline: 'sam bór, łąki jak na lekarstwo',
    sky: [0x4d7f9c, 0xe4d9bd], skyMid: 0xa9c2bf, fog: [16, 92], ground: [0x35602b, 0x5b7a30, 0x9a7a34],
    grass: { n: 0.8, tip: 0xb9b552, h: 0.32 }, path: 0x7e5a3a, lane: 0xb48a58,
    hemi: [0xd8e6e2, 0x4f5a34, 1.45], sun: { color: 0xffdca0, intensity: 2.7 }, fill: 0.75,
    orb: 'sun', orbColor: 0xffe0a4, orbAt: [-15, 15], hills: [0x7f9f98, 0x44685a], mountains: 0x8aa0ac, peaks: 0.5,
    clouds: 0.45, cloudLight: 0xfff4de, cloudShade: 0xa8b2b4,
    trees: ['pine', 'pine', 'birch'], crowns: [0xe2a22c, 0xd9b53a, 0xc97a24, 0x8fa53a],
    deco: ['ferns', 'mushrooms', 'stones'], weather: 'leaves', weatherColors: [0xe0a02a, 0xc8641e, 0xe8c840],
    look: { exposure: 1.02, bloom: 0.32, rays: 0.45, sat: 1.12, vig: 0.34, lift: 0x020302 },
    accent: '#e9b44c',
  },
  {
    id: 'las', name: 'Las Ostoi', tagline: 'Letni poranek, pachnie żywicą',
    sky: [0x2f7fd8, 0xd3e8ea], skyMid: 0x86c1ee, fog: [30, 112], ground: [0x3f7a2c, 0x5f9a35, 0x8aa84a],
    grass: { n: 1, tip: 0xa6d455, h: 0.34 }, path: 0x9c7448, lane: 0xc9a468,
    hemi: [0xcfe6ff, 0x5a7a3a, 1.5], sun: { color: 0xfff0c8, intensity: 2.5 }, fill: 0.75,
    orb: 'sun', orbColor: 0xfff0c0, orbAt: [-19, 17], hills: [0x6f9fae, 0x4d8060], mountains: 0x7f9fc4, peaks: 0.8,
    clouds: 0.5, cloudLight: 0xffffff, cloudShade: 0xa9c0da,
    trees: ['pine', 'leafy', 'birch'], crowns: [0x4f9a34, 0x6cb23e, 0x3f8a36, 0x86bf48],
    deco: ['flowers', 'ferns', 'mushrooms', 'stones'], weather: 'pollen', weatherColors: [0xfff6c0, 0xffffff],
    look: { exposure: 1, bloom: 0.3, rays: 0.4, sat: 1.1, vig: 0.3, lift: 0x000204 },
    accent: '#9be37a',
  },
  {
    id: 'jesien', name: 'Złota jesień', tagline: 'Liście szeleszczą pod stopami',
    sky: [0x4f7fb8, 0xf6d7a2], skyMid: 0xc9c4b4, fog: [26, 108], ground: [0x8a6a2c, 0xb0822f, 0xc4602a],
    grass: { n: 0.7, tip: 0xe6bf5a, h: 0.36 }, path: 0x86603c, lane: 0xc09455,
    hemi: [0xffe2ba, 0x7a5a2a, 1.4], sun: { color: 0xffbf70, intensity: 2.8 }, fill: 0.7,
    orb: 'sun', orbColor: 0xffce82, orbAt: [-17, 12], hills: [0xc09272, 0x9a6a3c], mountains: 0xa08aa0, peaks: 0.65,
    clouds: 0.5, cloudLight: 0xffe9cc, cloudShade: 0xb8a0a4,
    trees: ['leafy', 'birch', 'pine'], crowns: [0xe8861c, 0xf4b72a, 0xd2461e, 0xe06a1c, 0xf0cf3a],
    deco: ['mushrooms', 'stones', 'ferns'], weather: 'leaves', weatherColors: [0xf0921e, 0xdc4e22, 0xf6c638, 0xb84a1c],
    look: { exposure: 1.1, bloom: 0.3, rays: 0.38, sat: 1.14, vig: 0.32, lift: 0x040200 },
    accent: '#ffb36b',
  },
  {
    id: 'zima', name: 'Zimowy bór', tagline: 'Śnieg skrzypi, para z ust',
    sky: [0x5c93cf, 0xe3e6f0], skyMid: 0xa9c9ea, fog: [24, 104], ground: [0xd4e1f2, 0xf0f5fc, 0xb9cfea],
    grass: { n: 0.16, tip: 0xe0d2b0, h: 0.42 }, path: 0x9fb2c9, lane: 0xc6d6ea,
    hemi: [0xd4e6ff, 0xb9cbe4, 1.6], sun: { color: 0xffe6c4, intensity: 2 }, fill: 0.55,
    orb: 'sun', orbColor: 0xffecd0, orbAt: [-18, 13], hills: [0xa9c0da, 0x7f9fbe], mountains: 0x8ea6c8, peaks: 1, snowy: true,
    clouds: 0.45, cloudLight: 0xffffff, cloudShade: 0xb4c6dc,
    trees: ['snowpine', 'snowpine', 'birch'], crowns: [0xdfe9f4, 0xc9d9ea],
    deco: ['snowmounds', 'snowstones'], weather: 'snow', weatherColors: [0xffffff],
    look: { exposure: 0.9, bloom: 0.26, rays: 0.4, sat: 1.12, vig: 0.3, lift: 0x000206 },
    accent: '#bfe3ff',
  },
  {
    id: 'kupala', name: 'Noc Kupały', tagline: 'Ogniska, świetliki i kwiat paproci',
    sky: [0x070c2e, 0x4a3a78], skyMid: 0x1c2460, fog: [22, 100], ground: [0x1f4a34, 0x2c6440, 0x3a5a5a],
    grass: { n: 1, tip: 0x6fae7a, h: 0.36 }, path: 0x6a5647, lane: 0x937a5c,
    hemi: [0x7f8cf0, 0x24483a, 1.25], sun: { color: 0xa9baff, intensity: 1.7 }, fill: 0.6,
    orb: 'moon', orbColor: 0xfff2d0, orbAt: [-17, 18], hills: [0x2d2a66, 0x1b2f4a], mountains: 0x3a357c, peaks: 0.7,
    clouds: 0.3, cloudLight: 0x6a68b0, cloudShade: 0x1c1f4c,
    trees: ['pine', 'leafy'], crowns: [0x2f6a44, 0x3a7a4a, 0x2a5a52],
    deco: ['fires', 'ferns', 'flowers', 'stones'], weather: 'fireflies', weatherColors: [0xd8ff5a, 0xffe45a],
    look: { exposure: 1.1, bloom: 0.5, rays: 0, sat: 1.12, vig: 0.4, lift: 0x02020a },
    fern: true, accent: '#d8b4ff',
  },
];

export const locById = (id: LocId) => LOCATIONS.find(l => l.id === id) ?? LOCATIONS[0];

/** Lokacja dnia: co dzień inna, stała w ciągu dnia (klucz RRRR-MM-DD). */
export function locationOfDay(day: string): LocId {
  const [y, m, d] = day.split('-').map(Number);
  const n = Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  return LOCATIONS[n % LOCATIONS.length].id;
}
