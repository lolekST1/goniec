// Testy logiki: node src/sim.test.ts
import assert from 'node:assert/strict';
import { Worker } from 'node:worker_threads';
import { ERRS, play, RUNS } from './bot.test.ts';
import type { Report } from './bot.test.ts';
import { Run } from './sim.ts';
import { T } from './tuning.ts';
import { ROUTES } from './routes.ts';
import { newlyAffordable, SUITS } from './look.ts';

const DT = 1 / 60;
// Każda trasa w osobnym wątku (check w bot.test.ts): 60 ziaren bez potknięcia i pomiar trudności.
const reports = await Promise.all(ROUTES.map(route => new Promise<Report>((ok, no) => {
  new Worker(new URL('./bot.test.ts', import.meta.url), { workerData: route.id }).on('message', ok).on('error', no);
})));
const pct = (a: number[]) => a.map(v => `${Math.round(v)}%`).join(' / ');
console.log(`Do celu dobiega bot, który gubi ${ERRS.map(e => `${e * 100}%`).join(' / ')} przeszkód (${RUNS} przebiegów):`);
ROUTES.forEach((route, i) => {
  const q = reports[i];
  console.log(`${route.name}: ${pct(q.done)}${route.leszy ? `, a gdy myli się u leszego ${pct(q.fooled)}` : ''}; bez błędów ${q.time.toFixed(0)} s, stref duchów na 3 km: ${q.zones.toFixed(1)}`);
  assert.ok(q.time >= 100 && q.time <= 150, `${route.name}: bieg trwa ${q.time.toFixed(0)} s`);
});
// Każda następna trasa jest trudniejsza dla każdego gracza, także dla takiego, którego leszy co czwarty raz zwiedzie
// (bot zawsze wie, gdzie jest wstążka, a człowiek nie). Remis wolno tylko przy 100%.
const GOAL = [100, 65, 52, 40, 28];   // ile procent prób ma się udać botowi, który gubi 15% przeszkód
reports.forEach((q, i) => {
  assert.ok(Math.abs(q.done[1] - GOAL[i]) <= 5, `${ROUTES[i].name}: ${q.done[1].toFixed(1)}% zamiast około ${GOAL[i]}%`);
  if (i) for (const k of ['done', 'fooled'] as const) ERRS.forEach((e, n) => {
    const was = reports[i - 1][k][n], now = q[k][n];
    assert.ok(now < was || (now === 100 && was === 100), `${ROUTES[i].name} nie jest trudniejsza od poprzedniej trasy (${k}, bot gubi ${e * 100}%): ${was.toFixed(1)}% i ${now.toFixed(1)}%`);
  });
});
// Kto nie patrzy na kładki i cienie, ten obrywa: strefy nie da się przebiec środkiem.
for (const [id, kind] of [['jezierzysko', 'flood'], ['lany', 'noon']] as const) {
  let hit = 0, all = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const r = new Run(seed, false, ROUTES.find(q => q.id === id)!);
    while (r.zones.length === 0 && r.m < 4000) { r.obstacles = []; r.storm = 30; if (r.toFork < 5) r.act(r.seg.good < 0 ? 'left' : 'right'); r.update(DT); }
    const z = r.zones[0]; r.lane = 0;
    while (!z.done) { r.obstacles = []; r.storm = 30; r.update(DT); }
    assert.equal(z.kind, kind); all++; if (!z.ok) hit++;
  }
  console.log(`${id}: środkiem drogi obrywa ${hit} z ${all}`);
  assert.ok(hit > all * 0.6);
}
assert.equal(play(3, { tutorial: true, goal: 400 }).n('hit'), 0, 'samouczek przechodni');

// Domowik: bez miski ubywa jagód, ale zima się nie zbliża; z miską domowik pomaga.
{
  const make = (feed: boolean) => {
    const r = new Run(4, false, ROUTES.find(q => q.id === 'wierzbnica')!);
    while (r.zones.length === 0) { r.obstacles = []; if (r.toFork < 5) r.act(r.seg.good < 0 ? 'left' : 'right'); r.update(DT); }
    const z = r.zones[0]; r.berries = []; r.bag.berries = 40; r.power = null; r.lane = feed ? z.pads[0].lane : -z.pads[0].lane;
    while (!z.done) { r.obstacles = []; r.update(DT); }
    return r;
  };
  const no = make(false), yes = make(true);
  assert.ok(no.bag.berries < 40 - T.grab && no.storm === no.route.gap && no.stumble === 0 && !no.power, 'bez miski');
  assert.ok(yes.bag.berries > no.bag.berries && yes.power === 'magnet', 'z miską');
  console.log(`domowik: z 40 jagód zostaje ${no.bag.berries} bez miski i ${yes.bag.berries} z miską`);
}
// Jagoda, która dotyka gońca (głowy w biegu, stóp w skoku), zawsze jest zebrana; ta wysoko nad głową zostaje.
{
  const got = (y: number, air = -1) => {
    const r = new Run(1);
    r.obstacles = []; r.airT = air; r.berries = [{ at: r.x + 0.3, lane: 0, y, got: false }];
    r.update(DT);
    return r.bag.berries === 1;
  };
  assert.ok(got(0.8) && got(1.81), 'jagoda na wysokości głowy');
  assert.ok(!got(2.35), 'na szczyt łuku trzeba skoczyć');
  const low = T.jumpTime * 0.23;   // stopy są wtedy nieco ponad metr nad ziemią
  assert.ok(got(0.8, low) && got(2.35, T.jumpTime / 2) && !got(0.8, T.jumpTime / 2), 'w skoku');
}
// Kto nic nie robi, tego zima dogania, ale nie od razu.
for (let seed = 1; seed <= 10; seed++) {
  const r = new Run(seed, true);
  while (!r.over && r.t < 200) r.update(DT);
  assert.ok(r.over && r.t > 9 && r.t < 60, `bezczynny: ${r.t.toFixed(1)} s`);
}

// Zła strona u leszego: ten sam rozstaj wraca, metry stoją, zamieć bliżej.
{
  const p = play(5, { fooled: 1 });
  assert.ok(p.r.over && p.n('loop') >= 3);
  const q = new Run(5);
  while (!q.seg.leszy) { q.seg.end = q.x + 1; q.obstacles = []; q.act(q.seg.good < 0 ? 'left' : 'right'); for (let i = 0; i < 40; i++) q.update(DT); }
  q.obstacles = []; q.seg.end = q.x + 5;
  const g = q.storm;
  q.act(q.seg.good > 0 ? 'left' : 'right');
  while (!q.seg.loop) q.update(DT);
  const m = q.m;
  for (let i = 0; i < 60; i++) q.update(DT);
  assert.equal(q.m, m, 'w pętli metry się nie liczą');
  assert.ok(q.storm < g);
}
// Koszula na lewą stronę: leszy nie myli.
{
  const q = new Run(5);
  q.seg.leszy = true; q.coat = 1; q.obstacles = []; q.seg.end = q.x + 5;
  q.act(q.seg.good > 0 ? 'left' : 'right');
  for (let i = 0; i < 60; i++) q.update(DT);
  assert.equal(q.seg.loop, false);
  assert.equal(q.coat, 0);
  assert.equal(q.storm, ROUTES.find(q => q.id === 'glusza')!.gap + T.coatPush, 'koszula cofa zimę także ponad zwykły odstęp');
}
// Ten sam przebieg z tego samego ziarna.
assert.deepEqual(play(9, { err: 0.2 }).log, play(9, { err: 0.2 }).log);

// Stroje: ceny rosną, a „Stać cię na strój” pojawia się tylko wtedy, gdy jagód wystarczyło dopiero po tym biegu.
assert.deepEqual(SUITS.map(s => s.price), SUITS.map(s => s.price).sort((a, b) => a - b));
assert.deepEqual(newlyAffordable(149, 150, []).map(s => s.id), ['leszy']);
assert.deepEqual(newlyAffordable(150, 299, []), []);
assert.deepEqual(newlyAffordable(100, 320, ['leszy']).map(s => s.id), ['wilk']);
console.log('OK');
