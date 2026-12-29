// Dźwięki syntezowane w przeglądarce (Web Audio): bez plików, od razu działają na TV.
// Przeglądarka pozwala grać dopiero po pierwszym kliknięciu, więc kontekst powstaje leniwie.
const MUTE = 'goniec-mute';
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = (() => { try { return localStorage.getItem(MUTE) === '1'; } catch { return false; } })();

function ac(): AudioContext | null {
  if (muted) return null;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  try { localStorage.setItem(MUTE, m ? '1' : '0'); } catch { /* bez pamięci przeglądarki: tylko na tę sesję */ }
}
/** Odblokowanie dźwięku przy pierwszym kliknięciu (wymóg przeglądarek). */
export function unlockAudio() { addEventListener('pointerdown', () => ac(), { once: true }); addEventListener('keydown', () => ac(), { once: true }); }

function tone(freq: number, dur: number, o: { type?: OscillatorType; to?: number; vol?: number; at?: number } = {}) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator(), g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(o.vol ?? 0.5, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur: number, o: { vol?: number; freq?: number; at?: number } = {}) {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + (o.at ?? 0);
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf;
  f.type = 'lowpass'; f.frequency.value = o.freq ?? 900;
  g.gain.value = o.vol ?? 0.6;
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

const notes = (list: number[], step: number, o: { type?: OscillatorType; vol?: number; dur?: number } = {}) =>
  list.forEach((f, i) => tone(f, o.dur ?? 0.18, { type: o.type ?? 'triangle', vol: o.vol ?? 0.35, at: i * step }));

let gust: { g: GainNode; f: BiquadFilterNode } | null = null;
/** Wiatr zamieci: 0 = cisza, 1 = zima tuż za plecami. */
export function wind(k: number) {
  if (!ctx && k === 0) return;
  const c = ac();
  if (!c || !master) { if (gust && ctx) gust.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); return; }
  if (!gust) {
    const n = c.sampleRate * 3, buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < n; i++) { b = b * 0.97 + (Math.random() * 2 - 1) * 0.12; d[i] = b * Math.min(1, i / 9000, (n - i) / 9000); }
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = buf; src.loop = true; f.type = 'bandpass'; f.Q.value = 1.6; g.gain.value = 0;
    src.connect(f).connect(g).connect(master); src.start();
    gust = { g, f };
  }
  gust.g.gain.setTargetAtTime(k * 1.5, c.currentTime, 0.25);
  gust.f.frequency.setTargetAtTime(260 + k * 620 + Math.sin(c.currentTime * 1.7) * 90, c.currentTime, 0.2);
}

export const sfx = {
  berry: (n: number) => tone(620 * Math.pow(2, [0, 2, 4, 7, 9, 12][n % 6] / 12), 0.12, { type: 'triangle', vol: 0.22 }),
  step: () => noise(0.05, { vol: 0.12, freq: 420 }),
  splash: () => noise(0.35, { vol: 0.4, freq: 1800 }),
  firework: () => { tone(500 + Math.random() * 500, 0.16, { type: 'sine', to: 1700, vol: 0.05 }); noise(0.45, { vol: 0.3, freq: 700 + Math.random() * 900, at: 0.12 }); },
  horn: () => { for (const [f, t, d] of [[196, 0, 0.35], [294, 0.32, 0.75]]) { tone(f, d, { type: 'sawtooth', vol: 0.14, at: t }); tone(f * 1.005, d, { type: 'triangle', vol: 0.25, at: t }); } },
  noon: () => { tone(1568, 1.3, { type: 'sine', to: 1480, vol: 0.12 }); tone(2093, 1.3, { type: 'sine', to: 1976, vol: 0.09, at: 0.08 }); noise(1.1, { vol: 0.06, freq: 7000 }); },
  leszy: () => { tone(98, 1.1, { type: 'sawtooth', to: 73, vol: 0.2 }); tone(147, 1.1, { type: 'sine', to: 110, vol: 0.25, at: 0.1 }); noise(0.9, { vol: 0.2, freq: 240 }); },
  coin: () => { tone(1320, 0.08, { type: 'square', vol: 0.12 }); tone(1760, 0.16, { type: 'square', vol: 0.12, at: 0.06 }); },
  jump: () => tone(300, 0.25, { type: 'triangle', to: 760, vol: 0.3 }),
  land: () => noise(0.12, { vol: 0.35, freq: 400 }),
  hop: () => { tone(660, 0.1, { type: 'triangle', vol: 0.25 }); tone(990, 0.14, { type: 'triangle', vol: 0.25, at: 0.08 }); },
  kick: () => { noise(0.18, { vol: 0.7, freq: 1200 }); tone(140, 0.2, { to: 60, vol: 0.6 }); },
  hit: () => { tone(220, 0.35, { type: 'sawtooth', to: 70, vol: 0.25 }); noise(0.2, { vol: 0.4, freq: 600 }); },
  lane: () => tone(500, 0.15, { type: 'sine', to: 900, vol: 0.2 }),
  chest: () => notes([523, 659, 784, 1047], 0.07, { type: 'square', vol: 0.15 }),
  bigcoin: () => notes([1047, 1319, 1568, 2093], 0.05, { type: 'square', vol: 0.12, dur: 0.12 }),
  fern: () => { notes([784, 988, 1175, 1568, 1976, 2349], 0.09, { type: 'sine', vol: 0.3, dur: 0.5 }); noise(1.2, { vol: 0.08, freq: 6000 }); },
  combo: (n: number) => tone(440 * Math.pow(2, Math.min(n, 24) / 12), 0.15, { type: 'triangle', vol: 0.25 }),
  bounce: (n: number) => { tone(180 + Math.min(n, 40) * 12, 0.12, { type: 'sine', to: 90, vol: 0.6 }); noise(0.05, { vol: 0.3, freq: 2000 }); },
  drop: () => tone(400, 0.6, { type: 'triangle', to: 90, vol: 0.3 }),
  beep: () => tone(660, 0.12, { type: 'square', vol: 0.15 }),
  go: () => tone(1320, 0.3, { type: 'square', vol: 0.18 }),
  fanfare: () => {
    const tune: [number, number, number][] = [[523, 0, 0.18], [523, 0.18, 0.18], [523, 0.36, 0.18], [659, 0.54, 0.4], [587, 0.98, 0.2], [659, 1.18, 0.2], [784, 1.4, 0.9], [1047, 2.35, 1.3]];
    for (const [f, t, d] of tune) { tone(f, d, { type: 'square', vol: 0.12, at: t }); tone(f / 2, d, { type: 'triangle', vol: 0.3, at: t }); tone(f * 1.26, d, { type: 'triangle', vol: 0.12, at: t }); }
    for (let i = 0; i < 9; i++) noise(0.14, { vol: 0.5, freq: 220, at: i * 0.36 });
  },
  record: () => notes([784, 988, 1175, 1568], 0.1, { type: 'triangle', vol: 0.35, dur: 0.3 }),
  creak: () => tone(180, 0.5, { type: 'sawtooth', to: 120, vol: 0.12 }),                 // Baba Jaga się odwraca
  growl: () => { tone(90, 0.7, { type: 'sawtooth', to: 55, vol: 0.3 }); noise(0.6, { vol: 0.3, freq: 300 }); },   // Licho
  whoosh: () => { noise(0.28, { vol: 0.3, freq: 700 }); tone(220, 0.25, { type: 'sine', to: 140, vol: 0.12 }); },   // machnięcie skrzydeł
  click: () => tone(900, 0.05, { type: 'square', vol: 0.08 }),
};
