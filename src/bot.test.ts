// Bot do testów: przebiega trasę i myli się tak często, jak mu się każe. Uruchomiony jako wątek (sim.test.ts)
// sprawdza jedną trasę i odsyła wyniki, dzięki czemu wszystkie trasy liczą się równolegle.
import assert from 'node:assert/strict';
import { parentPort, workerData } from 'node:worker_threads';
import { rng, Run } from './sim.ts';
import type { Ev } from './sim.ts';
import { routeById } from './routes.ts';
import type { Route } from './routes.ts';

const DT = 1 / 60;
/** Bot reaguje dopiero, gdy przeszkoda jest o „react” sekund przed nim. err: szansa, że przeszkodę prześpi.
 *  fooled: szansa, że u leszego skręci w złą stronę, jak dziecko, które nie zauważy wstążki. */
export function play(seed: number, o: { react?: number; err?: number; fooled?: number; goal?: number; tutorial?: boolean; route?: Route } = {}) {
  const r = new Run(seed, o.tutorial, o.route), log: Ev[] = [], seen = new Set<unknown>();
  const rnd = rng(seed * 7 + 1);
  while (!r.over && r.m < (o.goal ?? 3000) && r.t < 900) {
    const n = r.next();
    if (n && !seen.has(n)) {
      const row = r.obstacles.filter(x => x.at === n.at && !x.done), side = ['rock', 'stump', 'roller'].includes(n.kind);
      const lead = side ? (o.react ?? 0.6) * (n.kind === 'roller' ? 1.6 : 1) : n.kind === 'branch' ? 0.2 : n.kind === 'stream' ? 0.2 : 0.35;
      if (n.at - r.x < r.speed * lead) {
        if (side) {
          const free = [-1, 0, 1].filter(l => !row.some(x => x.lane === l)).sort((a, b) => Math.abs(a - r.lane) - Math.abs(b - r.lane))[0];
          assert.notEqual(free, undefined, 'zawsze jest wolny tor');
          if (free === r.lane) seen.add(n);
          else if (rnd() < (o.err ?? 0)) seen.add(n);
          else log.push(...r.act(free < r.lane ? 'left' : 'right'));
        } else { seen.add(n); if (rnd() >= (o.err ?? 0)) log.push(...r.act(n.kind === 'branch' ? 'down' : 'up')); }
      }
    }
    // Strefy duchów: bot celuje w kładkę albo cień, w którym będzie za chwilę.
    const z = r.zones.find(q => !q.done && q.at - r.x < r.speed * 0.6 && q.at + q.len > r.x);
    if (z) {
      const ahead = r.x + r.speed * 0.25, p = z.pads.find(q => q.b > ahead) ?? z.pads[z.pads.length - 1];
      if (p.lane !== r.lane && !seen.has(p)) { if (rnd() < (o.err ?? 0)) seen.add(p); else log.push(...r.act(p.lane < r.lane ? 'left' : 'right')); }
    }
    if (r.toFork < 5 && !r.turning && !seen.has(r.seg)) {
      seen.add(r.seg);
      if (rnd() >= (o.err ?? 0)) log.push(...r.act((r.seg.leszy && rnd() < (o.fooled ?? 0) ? -r.seg.good : r.seg.good) < 0 ? 'left' : 'right'));
    }
    log.push(...r.update(DT));
  }
  return { r, log, n: (k: Ev['kind']) => log.filter(e => e.kind === k).length };
}

/** Tyle przebiegów na jeden wynik: przy 80 odsetek wahał się o kilkanaście punktów. */
export const RUNS = 300;
export const ERRS = [0.25, 0.15, 0.08];
/** done: % prób zakończonych na mecie dla kolejnych ERRS; fooled: to samo, gdy bot co czwarty raz daje się zwieść leszemu. */
export interface Report { zones: number; time: number; done: number[]; fooled: number[] }

/** Trasa jest do przebiegnięcia bez potknięcia na każdym z 60 ziaren, także przy reakcji 0,45 s. Potem pomiar trudności. */
function check(route: Route): Report {
  let zones = 0;
  const times: number[] = [];
  for (let seed = 1; seed <= 60; seed++) {
    const p = play(seed, { react: 0.45, route });
    const bad = (['hit', 'miss', 'zonehit'] as const).map(k => p.n(k));
    assert.deepEqual(bad, [0, 0, 0], `${route.name}, ziarno ${seed}: potknięcia, rozstaje, duchy = ${bad}`);
    assert.ok(p.r.m >= 3000);
    zones += p.n('zonepass');
    const d = play(seed, { react: 0.45, route, goal: route.goal });   // meta: prosta, brama tam, gdzie kończą się metry, i pusto przed nią
    times.push(d.r.t);
    assert.equal(d.n('final'), 1);
    assert.ok(Math.abs(d.r.gate - d.r.x) < 1.5, `brama ${d.r.gate.toFixed(1)}, goniec ${d.r.x.toFixed(1)}`);
    assert.ok(d.r.toFork > 60 && !d.r.obstacles.some(q => Math.abs(q.at - d.r.gate) < 20), `${route.name} ${seed}: przeszkoda na mecie`);
    if (!route.leszy) assert.equal(p.n('leszy'), 0);
  }
  assert.equal(zones > 0, Object.keys(route.zones).length > 0);
  const share = (err: number, fooled = 0) => Array.from({ length: RUNS }, (_, i) => play(i + 1, { err, fooled, goal: route.goal, route }).r).filter(r => r.delivered).length / RUNS * 100;
  const done = ERRS.map(e => share(e));
  return { zones: zones / 60, time: Math.max(...times), done, fooled: route.leszy ? ERRS.map(e => share(e, 0.25)) : done };
}
if (parentPort) parentPort.postMessage(check(routeById(workerData as string)));
