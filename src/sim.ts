// Logika biegu bez grafiki (testowana w sim.test.ts). Jednostki: metry, sekundy. Tor -1 = lewy, 0 = środek, 1 = prawy.
//
// Trasa składa się z odcinków. Każdy kończy się rozstajem: zwykłym (otwarta jedna strona) albo leszego (obie strony,
// dobra jest ta z czerwoną wstążką). Zła strona u leszego = ten sam rozstaj jeszcze raz, a metry się nie liczą.
// Nikt tu nie ginie: potknięcie skraca odstęp od zamieci, a gdy spadnie do zera, goniec wraca się ogrzać.
import { emptyBag, T } from './tuning.ts';
import type { Bag } from './tuning.ts';

export type Side = -1 | 1;
export type Kind = 'log' | 'branch' | 'stream' | 'rock' | 'stump' | 'chest';
export type Power = 'magnet' | 'x2' | 'coat';
export type Act = 'left' | 'right' | 'up' | 'down';

export interface Obstacle { kind: Kind; at: number; lane: number; done: boolean; ok?: boolean }
export interface Berry { at: number; lane: number; y: number; got: boolean }
export interface Segment { start: number; end: number; leszy: boolean; good: Side; loop: boolean; index: number }

export type Ev =
  | { kind: 'jump' | 'slide' | 'lane' | 'land' | 'miss' | 'loop' | 'leszy' | 'caught' | 'delivered' | 'mark' | 'push' }
  | { kind: 'turn'; dir: Side; trick: boolean }
  | { kind: 'hit' | 'pass'; ob: Obstacle }
  | { kind: 'berry'; n: number; at: Berry }
  | { kind: 'chest'; power: Power };

/** Tyle z biegu potrzebuje postać (avatar.ts). */
export interface Runner {
  speed: number; height: number; kickT: number; inLane: boolean; crouch: number; stumble: number; t: number;
  power: 'magnet' | 'x2' | null; powerLeft: number;
}

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const FULL: Kind[] = ['log', 'branch', 'stream'];   // na całą szerokość drogi: skok albo ślizg
export const speedAt = (m: number) => T.speed0 + (T.speed1 - T.speed0) * (1 - Math.exp(-m / T.speedM));

export class Run {
  x = 0;                 // droga razem z pętlami leszego (przewija las)
  m = 0;                 // metry do wyniku
  t = 0;
  speed: number = T.speed0;
  lane = 0; lat = 0;     // tor i płynne położenie w poprzek (m)
  airT = -1; slideT = -1;
  stumble = 0;
  storm: number = T.gap;         // ile metrów za plecami jest zamieć
  bag: Bag = emptyBag();
  power: 'magnet' | 'x2' | null = null; powerLeft = 0;
  coat = 0;              // na tyle rozstajów leszy traci moc (koszula na lewą stronę)
  turning: { dir: Side; t: number; swapped: boolean } | null = null;
  over = false; delivered = false;
  seg: Segment;
  obstacles: Obstacle[] = [];
  berries: Berry[] = [];
  private pending: Side | null = null;
  private buffer: { act: 'up' | 'down'; t: number } | null = null;
  private tutorial: boolean;
  private rand: () => number;
  private sinceLeszy = 0;
  private berryRow = 0;

  constructor(seed = 1, tutorial = false) {
    this.rand = rng(seed);
    this.tutorial = tutorial;
    this.seg = this.makeSegment(0, 0);
    this.fill();
  }

  get height() { const u = this.airT / T.jumpTime; return this.airT < 0 ? 0 : 4 * T.jumpH * u * (1 - u); }
  get sliding() { return this.slideT >= 0; }
  /** Metry do rozstaju. */
  get toFork() { return this.seg.end - this.x; }
  /** Leszy na tym rozstaju naprawdę myli (koszula na lewą stronę go rozbraja). */
  get tricky() { return this.seg.leszy && this.coat === 0; }
  isOpen(dir: Side) { return this.seg.leszy || dir === this.seg.good; }

  act(a: Act): Ev[] {
    if (this.over) return [];
    if (a === 'left' || a === 'right') {
      const dir: Side = a === 'left' ? -1 : 1;
      if (!this.turning && this.toFork <= Math.max(T.turnWindow, this.speed) && this.isOpen(dir)) { this.pending = dir; return []; }
      const lane = Math.max(-1, Math.min(1, this.lane + dir));
      if (lane === this.lane) return [];
      this.lane = lane;
      return [{ kind: 'lane' }];
    }
    if (a === 'down' && this.airT >= 0) {   // w powietrzu: szybkie lądowanie i od razu ślizg
      this.airT = Math.max(this.airT, T.jumpTime * 0.86);
      this.buffer = { act: 'down', t: this.t };
      return [];
    }
    return this.start(a);
  }

  private start(a: 'up' | 'down'): Ev[] {
    if (a === 'up') {
      if (this.airT >= 0) { this.buffer = { act: a, t: this.t }; return []; }
      this.slideT = -1; this.airT = 0;
      return [{ kind: 'jump' }];
    }
    this.slideT = 0;
    return [{ kind: 'slide' }];
  }

  update(dt: number): Ev[] {
    if (this.over) return [];
    const ev: Ev[] = [];
    this.t += dt;
    const goal = speedAt(this.m) * (this.stumble > 0 ? T.stumbleSlow : 1);
    this.speed += (goal - this.speed) * Math.min(1, dt * 5);
    this.stumble = Math.max(0, this.stumble - dt);
    const step = this.speed * dt, before = this.m;
    this.x += step;
    if (!this.seg.loop) this.m += step;
    if (this.storm < T.gap) this.storm = Math.min(T.gap, this.storm + T.regain * dt);   // ponad T.gap jest zapas z koszuli
    this.lat += (this.lane * T.laneW - this.lat) * Math.min(1, dt * T.laneRate);

    if (this.airT >= 0 && (this.airT += dt) >= T.jumpTime) {
      this.airT = -1;
      ev.push({ kind: 'land' });
    }
    if (this.slideT >= 0 && (this.slideT += dt) >= T.slideTime) this.slideT = -1;
    if (this.buffer && this.airT < 0) {
      const b = this.buffer;
      this.buffer = null;
      if (this.t - b.t < T.buffer) ev.push(...this.start(b.act));
    }
    if (this.power && (this.powerLeft -= dt) <= 0) this.power = null;

    this.collide(ev);
    this.pick(ev);
    this.fork(dt, ev);

    if (Math.floor(this.m / T.mark) > Math.floor(before / T.mark)) ev.push({ kind: 'mark' });
    if (!this.delivered && this.m >= T.goal) { this.delivered = true; ev.push({ kind: 'delivered' }); }
    if (this.storm <= 0) { this.storm = 0; this.over = true; ev.push({ kind: 'caught' }); }
    return ev;
  }

  private hurt(m: number) {
    this.storm -= m;
    this.stumble = T.stumble;
    this.airT = -1; this.slideT = -1; this.buffer = null;
  }

  private collide(ev: Ev[]) {
    for (const o of this.obstacles) {
      if (o.done) continue;
      const d = o.at - this.x;
      if (d > 0.55) continue;
      const near = Math.abs(o.lane * T.laneW - this.lat) < 0.95;
      if (o.kind === 'chest') {
        if (near && this.height < 1.1) { o.done = o.ok = true; ev.push(this.open()); }
        else if (d < -0.6) o.done = true;
        continue;
      }
      const clear = o.kind === 'branch' ? this.sliding : this.height > (o.kind === 'rock' || o.kind === 'stump' ? 0.75 : o.kind === 'stream' ? 0.12 : 0.45);
      if ((FULL.includes(o.kind) || near) && !clear && this.stumble <= 0) {
        o.done = true; o.ok = false;
        this.hurt(T.hit);
        ev.push({ kind: 'hit', ob: o });
      } else if (d < -(o.kind === 'stream' ? T.streamW : 0.5)) {
        o.done = true; o.ok = true;
        if (FULL.includes(o.kind) || near) ev.push({ kind: 'pass', ob: o });
      }
    }
    this.obstacles = this.obstacles.filter(o => o.at - this.x > -12);
  }

  private open(): Ev {
    const r = this.rand(), power: Power = r < 0.36 ? 'magnet' : r < 0.68 ? 'x2' : 'coat';
    if (power === 'coat') this.coat = T.coatForks;
    else { this.power = power; this.powerLeft = T.powerTime; }
    return { kind: 'chest', power };
  }

  private pick(ev: Ev[]) {
    const magnet = this.power === 'magnet';
    for (const b of this.berries) {
      if (b.got) continue;
      const d = b.at - this.x;
      if (d > (magnet ? 2.5 : 0.6) || d < -0.8) continue;
      if (!magnet && (Math.abs(b.lane * T.laneW - this.lat) > 0.8 || Math.abs(this.height + 0.8 - b.y) > 0.95)) continue;
      b.got = true;
      this.bag.berries += this.power === 'x2' ? 2 : 1;
      ev.push({ kind: 'berry', n: this.berryRow++, at: b });
    }
    this.berries = this.berries.filter(b => b.at - this.x > -3);
  }

  private fork(dt: number, ev: Ev[]) {
    const tr = this.turning;
    if (tr) {
      tr.t += dt;
      if (!tr.swapped && tr.t >= T.turnTime / 2) tr.swapped = true;
      if (tr.t >= T.turnTime) this.turning = null;
      return;
    }
    if (this.pending !== null && this.toFork <= this.speed * T.turnTime * 0.4) this.turn(this.pending, ev);
    else if (this.toFork <= -0.6) {   // nie skręcił: wpada w gąszcz, a droga sama go zawraca
      this.hurt(T.miss);
      ev.push({ kind: 'miss' });
      this.turn(this.seg.good, ev);
    }
  }

  private turn(dir: Side, ev: Ev[]) {
    const s = this.seg, wrong = this.tricky && dir !== s.good, trick = s.leszy;
    this.pending = null;
    this.turning = { dir, t: 0, swapped: false };
    ev.push({ kind: 'turn', dir, trick });
    if (wrong) {
      this.storm -= T.loop;
      this.bag.loops++;
      this.seg = { start: this.x, end: this.x + T.loopLen, leszy: true, good: this.rand() < 0.5 ? -1 : 1, loop: true, index: s.index };
      ev.push({ kind: 'loop' });
    } else {
      if (trick) { this.bag.forks++; if (this.coat > 0) { this.coat--; this.storm += T.coatPush; ev.push({ kind: 'push' }); } }
      this.seg = this.makeSegment(this.x, s.index + 1);
    }
    this.obstacles = []; this.berries = [];
    this.fill();
    if (this.seg.leszy && !this.seg.loop) ev.push({ kind: 'leszy' });
  }

  private makeSegment(start: number, index: number): Segment {
    const r = this.rand;
    const leszy = index >= 2 && (this.sinceLeszy >= 2 || index === 2 || r() < 0.4);
    this.sinceLeszy = leszy ? 0 : this.sinceLeszy + 1;
    const len = index === 0 ? (this.tutorial ? 150 : 95) : 80 + r() * 70 + Math.min(60, this.m / 30);
    return { start, end: start + len, leszy, good: r() < 0.5 ? -1 : 1, loop: false, index };
  }

  /** Przeszkody i jagody na odcinku: odstęp rośnie z prędkością, więc na reakcję zawsze jest podobny czas. */
  private fill() {
    const s = this.seg, r = this.rand, v = speedAt(this.m), last = s.end - Math.max(T.turnWindow, v) - 7;
    const put = (kind: Kind, at: number, lane = 0) => this.obstacles.push({ kind, at, lane, done: false });
    const row = (from: number, n: number, lane: number, y: (i: number) => number = () => 0.8) => { for (let i = 0; i < n; i++) if (from + i * 1.5 < s.end - 4) this.berries.push({ at: from + i * 1.5, lane, y: y(i), got: false }); };
    const arc = (at: number, lane: number) => row(at - 3 * 1.5 * v / 10, 7, lane, i => 0.8 + T.jumpH * (1 - ((i - 3) / 3.4) ** 2));
    if (s.loop) return row(s.start + 14, 6, 0);
    if (this.tutorial && s.index === 0) {
      row(24, 5, 0); put('log', 44); arc(44, 0); put('rock', 68, 0); row(64, 6, 1); put('branch', 98); row(94, 6, 0);
      return;
    }
    let at = s.start + (s.index ? 20 : 26) + v * 0.6;
    const hard = Math.min(1, this.m / 2200);
    let prev: Kind | '' = '';
    while (at < last) {
      const roll = r(), free = Math.floor(r() * 3) - 1;
      if (roll < 0.2) { put('log', at); arc(at, free); prev = 'log'; }
      else if (roll < 0.38) { put('branch', at); row(at - 3, 5, free); prev = 'branch'; }
      else if (roll < 0.5 && prev !== 'stream') { put('stream', at); arc(at + T.streamW / 2, free); prev = 'stream'; }
      else {   // jeden tor zawsze wolny; z czasem częściej dwa zajęte
        const lanes = [-1, 0, 1].filter(l => l !== free), both = r() < 0.35 + hard * 0.45;
        for (const l of both ? lanes : [lanes[Math.floor(r() * 2)]]) put(r() < 0.6 ? 'rock' : 'stump', at, l);
        row(at - 5, 7, free);
        prev = 'rock';
      }
      const gap = v * (1.5 - hard * 0.4) + 3 + r() * 7;
      if (gap > v * 1.35 && at + gap < last && r() < 0.16 && s.index > 0) put('chest', at + gap * 0.5, Math.floor(r() * 3) - 1);
      at += gap;
    }
  }

  /** Najbliższa przeszkoda przed graczem (podpowiedzi, bot w testach). */
  next(): Obstacle | undefined { return this.obstacles.find(o => !o.done && o.kind !== 'chest' && o.at > this.x); }
}
