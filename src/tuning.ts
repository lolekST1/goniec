// Wszystkie liczby balansu w jednym miejscu. Po zmianie: npm test (bot sprawdza, czy trasa da się przebiec).
export const T = {
  speed0: 8.5, speed1: 16, speedM: 1500,   // m/s na starcie, docelowo, i po ilu metrach robi się szybko
  laneW: 1.5, laneRate: 13,
  jumpTime: 0.78, jumpH: 1.55, slideTime: 0.75, buffer: 0.35,
  hit: 12, miss: 15, loop: 9,              // ile zamieć zyskuje: potknięcie, przegapiony rozstaj, pętla leszego
  coatForks: 2, coatPush: 14,              // koszula: na ile rozstajów leszego i o ile metrów każdy cofa zamieć
  stumble: 1.1, stumbleSlow: 0.55,
  turnWindow: 13, turnTime: 0.44, loopLen: 52,
  streamW: 2.4,
  pickLow: 0.45, pickHigh: 2,              // jagodę zbiera całe ciało: od tylu metrów pod stopami do tylu nad nimi
  powerTime: 12,
  // Strefy duchów, w sekundach biegu: długość kładki albo cienia i zakładka (kładki) lub przerwa (cienie).
  plank: 1.15, plankOver: 0.38, shade: 0.75, sun: 0.5,
  heatUp: 1.35, heatDown: 0.7,              // po tylu sekundach słońca dopada południca; tyle trwa ochłonięcie w cieniu
  house: 2.7, steal: 0.45, grab: 8, helper: 8,   // domowik: sekundy do kapliczki, co ile podbiera, ile porywa na odchodne, ile sekund pomaga
  rollV: 5.5, rollFrom: 48,                // głaz rusza z tylu metrów i toczy się z taką prędkością (m/s)
  mark: 500,                               // co ile metrów napis
} as const;

/** spirits: rozstaje leszego, topieliska wodnika i południa przebiegnięte bez szwanku. */
export interface Bag { berries: number; spirits: number; loops: number }
export const emptyBag = (): Bag => ({ berries: 0, spirits: 0, loops: 0 });
