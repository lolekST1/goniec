// Testy logiki: node src/sim.test.ts
import assert from 'node:assert/strict';
import { Run } from './sim.ts';
import type { Ev } from './sim.ts';
import { T } from './tuning.ts';

const DT = 1 / 60;
/** Bot reaguje dopiero, gdy przeszkoda jest o „react” sekund przed nim. err: szansa, że przeszkodę prześpi. */
function play(seed: number, o: { react?: number; err?: number; wrong?: boolean; goal?: number; tutorial?: boolean } = {}) {
  const r = new Run(seed, o.tutorial), log: Ev[] = [], seen = new Set<unknown>();
  let s = seed * 7 + 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  while (!r.over && r.m < (o.goal ?? 3000) && r.t < 900) {
    const n = r.next();
    if (n && !seen.has(n)) {
      const row = r.obstacles.filter(x => x.at === n.at && !x.done), side = n.kind === 'rock' || n.kind === 'stump';
      const lead = side ? (o.react ?? 0.6) : n.kind === 'branch' ? 0.2 : n.kind === 'stream' ? 0.2 : 0.35;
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
    if (r.toFork < 5 && !r.turning && !seen.has(r.seg)) {
      seen.add(r.seg);
      if (rnd() >= (o.err ?? 0)) log.push(...r.act((o.wrong && r.seg.leszy ? -r.seg.good : r.seg.good) < 0 ? 'left' : 'right'));
    }
    log.push(...r.update(DT));
  }
  return { r, log, n: (k: Ev['kind']) => log.filter(e => e.kind === k).length };
}

// Trasa jest do przebiegnięcia bez potknięcia, na każdym ziarnie, także przy reakcji 0,45 s.
for (let seed = 1; seed <= 60; seed++) {
  const p = play(seed, { react: 0.45 });
  assert.equal(p.n('hit') + p.n('miss'), 0, `ziarno ${seed}: ${p.n('hit')} potknięć, ${p.n('miss')} przegapionych rozstajów`);
  assert.ok(p.r.m >= 3000);
}
assert.equal(play(3, { tutorial: true, goal: 400 }).n('hit'), 0, 'samouczek przechodni');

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
  assert.equal(q.storm, T.gap + T.coatPush, 'koszula cofa zimę także ponad zwykły odstęp');
}
// Ten sam przebieg z tego samego ziarna.
assert.deepEqual(play(9, { err: 0.2 }).log, play(9, { err: 0.2 }).log);

// Podgląd trudności: jak daleko dobiega gracz, który gubi część przeszkód.
for (const err of [0.4, 0.25, 0.15, 0.08]) {
  const d = Array.from({ length: 80 }, (_, i) => play(i + 1, { err, goal: 6000 }).r).sort((a, b) => a.m - b.m);
  console.log(`gubi ${Math.round(err * 100)}% przeszkód: mediana ${Math.round(d[40].m)} m, ${Math.round(d[40].t)} s; do Jezierzyska dobiega ${Math.round(d.filter(x => x.m >= T.goal).length / 0.8)}%`);
}
console.log(`czas do Jezierzyska bez błędów: ${play(1, { goal: T.goal }).r.t.toFixed(0)} s`);
console.log('OK');
