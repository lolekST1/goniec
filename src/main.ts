// Gra: ekran tytułowy, bieg, podpowiedzi, wynik. Sterowanie gestami i klawiaturą. Zapis w pamięci przeglądarki.
import './style.css';
import { HEROES, World, webglProblem } from './world.ts';
import { Run } from './sim.ts';
import type { Act, Ev, Kind } from './sim.ts';
import { T } from './tuning.ts';
import { loadModel } from './meshAvatar.ts';
import { isMuted, setMuted, sfx, unlockAudio, wind } from './sfx.ts';
import { gfxMode, setGfx, stats } from './gfx.ts';
import type { GfxMode } from './gfx.ts';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const KEY = 'goniec-save';
interface Save { best: number; berries: number; hero: string; taught: string[]; delivered: boolean }
const save: Save = { best: 0, berries: 0, hero: HEROES[0].id, taught: [], delivered: false };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* gra działa też bez zapisu */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* j.w. */ } };

const POWER = { magnet: ['Magnes', 'Jagody same lecą do ręki'], x2: ['Pełny kosz', 'Każda jagoda liczy się podwójnie'], coat: ['Koszula na lewą stronę', 'Na dwóch rozstajach leszy cię przepuści i zatrzyma zimę'] } as const;
// Samouczek uczy czterech gestów, każdego raz. Ta sama lekcja dotyczy kilku przeszkód (kłoda i strumień to skok).
type Lesson = 'up' | 'down' | 'side' | 'turn';
const LESSON: Record<Kind | 'fork', Lesson | ''> = { log: 'up', stream: 'up', branch: 'down', rock: 'side', stump: 'side', chest: '', fork: 'turn' };
const TEACH: Record<Lesson, string> = {
  up: 'Przesuń w górę: skok', down: 'Przesuń w dół: ślizg', side: 'Przesuń w bok: zmiana toru', turn: 'Skręć tam, gdzie wisi czerwona wstążka',
};
// Zapisy z pierwszej wersji trzymały nazwy przeszkód zamiast gestów.
save.taught = [...new Set(save.taught.map(k => LESSON[k as Kind] || k))];

type Mode = 'menu' | 'run' | 'pause' | 'end';
let mode: Mode = 'menu', run = new Run(1), endT = 0, heroIx = Math.max(0, HEROES.findIndex(h => h.id === save.hero));
const show = (m: Mode) => { mode = m; document.body.dataset.mode = m; };

function say(title: string, sub = '', tone = '') {
  const b = $('say');
  b.className = tone;
  b.replaceChildren(Object.assign(document.createElement('b'), { textContent: title }), Object.assign(document.createElement('span'), { textContent: sub }));
  void b.offsetWidth;
  b.classList.add('on');
}

async function main() {
  const problem = webglProblem();
  if (problem) { $('load').textContent = problem; return; }
  const world = new World($<HTMLCanvasElement>('view'));
  world.onStep = () => sfx.step();
  const pick = async (i: number) => {
    heroIx = (i + HEROES.length) % HEROES.length;
    const h = HEROES[heroIx], my = heroIx;
    $('hero').textContent = h.name;
    save.hero = h.id; store();
    await loadModel(h.id);
    if (my === heroIx) world.setHero(h);
  };
  await pick(heroIx);
  document.body.classList.add('ready');
  unlockAudio();
  void Promise.all(HEROES.map(h => loadModel(h.id)));

  const paintMenu = () => {
    $('best').textContent = save.best ? `Rekord ${Math.round(save.best)} m` : 'Pierwszy bieg';
    $('jar').textContent = save.berries ? `${save.berries} jagód w spiżarni` : 'Spiżarnia czeka na jagody';
    $('mute').textContent = isMuted() ? 'Dźwięk: nie' : 'Dźwięk: tak';
    const g = gfxMode();
    $('gfx').textContent = `Obraz: ${g === 'auto' ? 'auto' : ['lekki', 'średni', 'pełny'][g]}`;
  };
  const start = () => {
    const veil = $('veil');
    veil.classList.remove('go'); void veil.offsetWidth; veil.classList.add('go');   // śnieg zasłania cięcie kamery
    sfx.whoosh();
    setTimeout(() => {
      world.reset();
      tip = ''; $('tip').className = '';
      run = new Run((Date.now() ^ (Math.random() * 1e9)) >>> 0, save.taught.length < 4);
      show('run');
      drawHud(true);
      say('Biegnij!', 'Zima idzie za tobą');
    }, 260);
  };
  const toMenu = () => { world.reset(); wind(0); paintMenu(); show('menu'); };
  const pause = (on: boolean) => { if (on && mode === 'run') { show('pause'); wind(0); } else if (!on && mode === 'pause') show('run'); };

  function finish() {
    const m = Math.floor(run.m), record = m > save.best;
    save.best = Math.max(save.best, m); save.berries += run.bag.berries; save.delivered ||= run.delivered;
    store();
    $('e-title').textContent = run.delivered ? 'Wieść doręczona' : 'Zima cię dogoniła';
    $('e-text').textContent = run.delivered
      ? 'W Jezierzysku już wiedzą, że wóz jest w drodze. Reszta trasy to był już bieg po rekord, a teraz czas się ogrzać.'
      : `Goniec wraca ogrzać się w osadzie. Do Jezierzyska zostało ${T.goal - m} m.`;
    $('e-m').textContent = String(m);
    $('e-b').textContent = String(run.bag.berries);
    $('e-f').textContent = String(run.bag.forks);
    $('e-rec').textContent = record ? 'Nowy rekord!' : `Rekord: ${Math.round(save.best)} m`;
    if (record) sfx.record();
    show('end');
  }

  let hud = '', pushAt = 0;
  function drawHud(force = false) {
    const m = Math.floor(run.m), k = `${m}|${run.bag.berries}|${Math.ceil(run.storm)}|${run.power}${Math.ceil(run.powerLeft)}|${run.coat}`;
    if (k === hud && !force) return;
    hud = k;
    $('m').textContent = String(m);
    $('goal').textContent = run.delivered ? 'za Jezierzyskiem' : `do Jezierzyska ${T.goal - m} m`;
    $('b').textContent = String(run.bag.berries);
    const near = Math.max(0, 1 - run.storm / T.gap);
    $('gap').style.setProperty('--k', String(near));
    $('gap').classList.toggle('danger', near > 0.6);
    $('frost').style.opacity = String(Math.max(0, near * 1.25 - 0.2));
    $('pow').textContent = [run.power && `${POWER[run.power][0]} ${Math.ceil(run.powerLeft)} s`, run.coat && `Koszula chroni jeszcze przez ${run.coat === 1 ? '1 rozstaj' : `${run.coat} rozstaje`} leszego`].filter(Boolean).join(' · ');
  }

  // Podpowiedź przy pierwszym spotkaniu z każdym gestem. Gdy przeszkoda albo rozstaj minie, lekcja jest skończona
  // na zawsze, także po potknięciu: napis ma uczyć na początku, a nie wracać w trakcie gry.
  let tip: Lesson | '' = '';
  function teach() {
    const o = run.next(), f = run.toFork < 24 && !run.turning;
    const what: Kind | 'fork' | '' = f ? 'fork' : o && o.at - run.x < 20 ? o.kind : '';
    const next = what ? LESSON[what] : '', key = next && !save.taught.includes(next) ? next : '';
    if (key === tip) return;
    if (tip) learned(tip);
    tip = key;
    const e = $('tip');
    e.className = key ? `on ${key}` : '';
    if (key) e.querySelector('span')!.textContent = TEACH[key];
  }
  const learned = (k: string) => { if (!save.taught.includes(k)) { save.taught.push(k); store(); } };

  function react(e: Ev) {
    world.event(e, run);
    switch (e.kind) {
      case 'jump': return sfx.jump();
      case 'slide': return sfx.whoosh();
      case 'land': return sfx.land();
      case 'lane': return;
      case 'berry': return sfx.berry(e.n);
      case 'pass': if (e.ob.kind === 'stream') sfx.splash(); return;
      case 'hit': sfx.hit(); navigator.vibrate?.(60); return say('Ups!', 'Zima jest bliżej', 'cold');
      case 'turn': return sfx.whoosh();
      case 'miss': sfx.hit(); navigator.vibrate?.(90); return say('Prosto w gąszcz', 'Na rozstaju skręć w stronę wstążki', 'cold');
      case 'leszy': {
        const r = run, tell = () => { if (run !== r || mode !== 'run') return; sfx.leszy(); run.tricky ? say('Leszy myli drogę', 'Szukaj czerwonej wstążki', 'moss') : say('Leszy cię nie zmyli', 'Masz koszulę na lewą stronę, więc skręć, gdzie chcesz', 'gold'); };
        if (performance.now() - pushAt < 200) setTimeout(tell, 1500); else tell();   // najpierw napis o cofniętej zimie
        return;
      }
      case 'loop': sfx.leszy(); return say('Kręcisz się w kółko', 'Leszy zawrócił cię na ten sam rozstaj', 'moss');
      case 'push': sfx.fern(); pushAt = performance.now(); return say('Zima zostaje w tyle', `Leszy zatrzymał ją o ${T.coatPush} metrów`, 'gold');
      case 'chest': sfx.chest(); return say(POWER[e.power][0], POWER[e.power][1], 'gold');
      case 'mark': sfx.bigcoin(); if (run.m < T.goal || run.delivered) say(`${Math.round(run.m / T.mark) * T.mark} m`, '', 'gold'); return;
      case 'delivered': sfx.fanfare(); return say('Jezierzysko!', 'Wieść doręczona. Biegnij dalej po rekord', 'gold');
      case 'caught': sfx.drop(); endT = 1.5; return;
    }
  }
  const act = (a: Act) => { if (mode === 'run') for (const e of run.act(a)) react(e); };

  // ---- gesty: ruch liczy się od razu po 26 px, bez czekania na podniesienie palca
  let px = 0, py = 0, down = false;
  const view = $('view');
  view.addEventListener('pointerdown', e => { down = true; px = e.clientX; py = e.clientY; });
  addEventListener('pointermove', e => {
    if (!down || mode !== 'run') return;
    const dx = e.clientX - px, dy = e.clientY - py;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return;
    act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy < 0 ? 'up' : 'down');
    down = false;
  });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { down = false; });
  addEventListener('touchmove', e => { if (mode === 'run') e.preventDefault(); }, { passive: false });
  const KEYS: Record<string, Act> = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', Space: 'up', ArrowDown: 'down', KeyS: 'down' };
  addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') return pause(mode === 'run');
    if (mode === 'run') { const a = KEYS[e.code]; if (a) { e.preventDefault(); if (!e.repeat) act(a); } }
    else if (e.code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) { if (mode === 'pause') pause(false); else start(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  const on = (id: string, f: () => void) => $(id).addEventListener('click', () => { sfx.click(); f(); ($(id) as HTMLButtonElement).blur(); });
  on('play', start); on('again', start); on('home', toMenu); on('quit', toMenu);
  on('resume', () => pause(false)); on('stop', () => pause(true));
  on('prev', () => void pick(heroIx - 1)); on('nxt', () => void pick(heroIx + 1));
  on('mute', () => { setMuted(!isMuted()); paintMenu(); });
  on('gfx', () => { const order: GfxMode[] = ['auto', 0, 1, 2]; setGfx(order[(order.indexOf(gfxMode()) + 1) % 4]); paintMenu(); });

  let last = performance.now();
  function loop(now: number) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (mode === 'menu') return world.menu(dt);
    if (mode === 'pause') return world.frame(run, 0);
    if (mode === 'run') {
      for (const e of run.update(dt)) react(e);
      drawHud(); teach();
      wind(Math.max(0, 1 - run.storm / T.gap));
      if (run.over && (endT -= dt) <= 0) finish();
    }
    world.frame(run, dt);
  }
  toMenu();
  requestAnimationFrame(loop);
  if (new URLSearchParams(location.search).has('test')) Object.assign(window, { __game: { world, stats, act, start, get run() { return run; }, get mode() { return mode; } } });
}
main().catch(e => { console.error(e); $('load').textContent = 'Nie udało się wczytać gry. Odśwież stronę.'; });
