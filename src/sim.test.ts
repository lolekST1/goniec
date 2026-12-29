// Testy logiki: node src/sim.test.ts
import assert from 'node:assert/strict';
import { Run } from './sim.ts';
import type { Ev } from './sim.ts';
import { T } from './tuning.ts';
import { ROUTES } from './routes.ts';
import type { Route } from './routes.ts';

const DT = 1 / 60;
/** Bot reaguje dopiero, gdy przeszkoda jest o „react” sekund przed nim. err: szansa, że przeszkodę prześpi. */
function play(seed: number, o: { react?: number; err?: number; wrong?: boolean; goal?: number; tutorial?: boolean; route?: Route } = {}) {
  const r = new Run(seed, o.tutorial, o.route), log: Ev[] = [], seen = new Set<unknown>();
  let s = seed * 7 + 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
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
      if (rnd() >= (o.err ?? 0)) log.push(...r.act((o.wrong && r.seg.leszy ? -r.seg.good : r.seg.good) < 0 ? 'left' : 'right'));
    }
    log.push(...r.update(DT));
  }
  return { r, log, n: (k: Ev['kind']) => log.filter(e => e.kind === k).length };
}

// Trasa jest do przebiegnięcia bez potknięcia, na każdym ziarnie, także przy reakcji 0,45 s.
for (const route of ROUTES) {
  let zones = 0, rollers = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const p = play(seed, { react: 0.45, route });
    const bad = (['hit', 'miss', 'zonehit'] as const).map(k => p.n(k));
    assert.deepEqual(bad, [0, 0, 0], `${route.name}, ziarno ${seed}: potknięcia, rozstaje, duchy = ${bad}`);
    assert.ok(p.r.m >= 3000);
    zones += p.n('zonepass'); rollers += p.log.filter(e => e.kind === 'pass' && e.ob.kind === 'roller').length;
    const d = play(seed, { react: 0.45, route, goal: route.goal });   // meta: prosta, brama tam, gdzie kończą się metry, i pusto przed nią
    assert.equal(d.n('final'), 1);
    assert.ok(Math.abs(d.r.gate - d.r.x) < 1.5, `brama ${d.r.gate.toFixed(1)}, goniec ${d.r.x.toFixed(1)}`);
    assert.ok(d.r.toFork > 60 && !d.r.obstacles.some(q => Math.abs(q.at - d.r.gate) < 20), `${route.name} ${seed}: przeszkoda na mecie`);
    if (!route.leszy) assert.equal(p.n('leszy'), 0);
  }
  console.log(`${route.name}: 60 tras bez potknięcia, na trasę ${(zones / 60).toFixed(1)} stref duchów`);
  assert.equal(zones > 0, Object.keys(route.zones).length > 0);
}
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
// Kto nic nie robi, tego zima dogania, ale nie od razu.
for (let seed = 1; seed <= 10; seed++) {
  const r = new Run(seed, true);
  while (!r.over && r.t < 200) r.update(DT);
  assert.ok(r.over && r.t > 9 && r.t < 60, `bezczynny: ${r.t.toFixed(1)} s`);
}

// Zła strona u leszego: ten sam rozstaj wraca, metry stoją, zamieć bliżej.
{
  const p = play(5, { wrong: true });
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

// Podgląd trudności: jak daleko dobiega gracz, który gubi część przeszkód.
for (const route of ROUTES) for (const err of [0.25, 0.15, 0.08]) {
  const d = Array.from({ length: 80 }, (_, i) => play(i + 1, { err, goal: 6000, route }).r).sort((a, b) => a.m - b.m);
  console.log(`${route.name}, gubi ${Math.round(err * 100)}% przeszkód: mediana ${Math.round(d[40].m)} m, ${Math.round(d[40].t)} s; do celu dobiega ${Math.round(d.filter(x => x.m >= route.goal).length / 0.8)}%`);
}
for (const route of ROUTES) console.log(`${route.name}, czas do celu bez błędów: ${play(1, { goal: route.goal, route }).r.t.toFixed(0)} s`);
console.log('OK');
