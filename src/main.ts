// Gra: ekran tytułowy, bieg, podpowiedzi, wynik. Sterowanie gestami i klawiaturą. Zapis w pamięci przeglądarki.
import './style.css';
import { HEROES, World, webglProblem } from './world.ts';
import { Run } from './sim.ts';
import type { Act, Ev, Kind } from './sim.ts';
import { T } from './tuning.ts';
import { OPEN_AT_START, OPEN_BY_METERS, ROUTES } from './routes.ts';
import type { RouteId } from './routes.ts';
import { newlyAffordable, suitById, SUITS } from './look.ts';
import type { SuitId } from './types.ts';
import { loadModel } from './meshAvatar.ts';
import { isMuted, setMuted, sfx, unlockAudio, wind } from './sfx.ts';
import { gfxMode, setGfx, stats } from './gfx.ts';
import type { GfxMode } from './gfx.ts';

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E;
const KEY = 'goniec-save';
/** best i total: metry na każdej trasie (najdłuższy bieg i suma); done: trasy przebiegnięte do celu; suits: kupione stroje, suit: założony. */
interface Save { best: Partial<Record<RouteId, number>>; total: Partial<Record<RouteId, number>>; done: RouteId[]; route: RouteId; berries: number; hero: string; taught: string[]; suits: SuitId[]; suit: SuitId }
const save: Save = { best: {}, total: {}, done: [], route: 'wierzbnica', berries: 0, hero: HEROES[0].id, taught: [], suits: [], suit: 'none' };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* gra działa też bez zapisu */ }
// Pierwsza wersja znała jedną trasę: best był liczbą, a delivered mówiło, czy goniec dobiegł.
const old = save as unknown as { best: unknown; delivered?: boolean };
if (typeof old.best === 'number') { const m = old.best; save.best = { glusza: m }; save.total = { glusza: m }; if (old.delivered) save.done = ['glusza']; delete old.delivered; save.route = 'glusza'; }
save.suits = save.suits.filter(suitById);
if (!save.suits.includes(save.suit)) save.suit = 'none';
const params = new URLSearchParams(location.search);
/** Początek szlaku jest otwarty od razu, każda następna po dobiegnięciu do niej albo po wybieganych metrach. */
const isOpen = (i: number) => i < OPEN_AT_START || params.has('trasy') || save.done.includes(ROUTES[i - 1].id) || (save.total[ROUTES[i - 1].id] ?? 0) >= OPEN_BY_METERS;
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* j.w. */ } };

const POWER = { magnet: ['Magnes', 'Jagody same lecą do ręki'], x2: ['Pełny kosz', 'Każda jagoda liczy się podwójnie'], coat: ['Koszula na lewą stronę', 'Na dwóch rozstajach leszy cię przepuści i zatrzyma zimę'] } as const;
// Samouczek uczy czterech gestów, każdego raz. Ta sama lekcja dotyczy kilku przeszkód (kłoda i strumień to skok).
type Lesson = 'up' | 'down' | 'side' | 'turn';
const LESSON: Record<Kind | 'fork', Lesson | ''> = { log: 'up', stream: 'up', branch: 'down', rock: 'side', stump: 'side', roller: 'side', chest: '', fork: 'turn' };
const TEACH: Record<Lesson, string> = {
  up: 'Przesuń w górę: skok', down: 'Przesuń w dół: ślizg', side: 'Przesuń w bok: zmiana toru', turn: 'Skręć tam, gdzie wisi czerwona wstążka',
};
// Zapisy z pierwszej wersji trzymały nazwy przeszkód zamiast gestów.
save.taught = [...new Set(save.taught.map(k => LESSON[k as Kind] || k))];

type Mode = 'menu' | 'shop' | 'run' | 'pause' | 'feast' | 'end';
let mode: Mode = 'menu', run = new Run(1), endT = 0, heroIx = Math.max(0, HEROES.findIndex(h => h.id === save.hero));
let routeIx = Math.max(0, ROUTES.findIndex(r => r.id === save.route));
let suitIx = 0;
const show = (m: Mode) => { mode = m; document.body.dataset.mode = m; };

const jagody = (n: number) => `${n} ${n === 1 ? 'jagoda' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'jagody' : 'jagód'}`;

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
  /** Ubiera gońca: przy strojach w ten oglądany, wszędzie indziej w założony. */
  const dress = () => world.setHero(HEROES[heroIx], mode === 'shop' ? SUITS[suitIx].id : save.suit);
  const pick = async (i: number) => {
    heroIx = (i + HEROES.length) % HEROES.length;
    const h = HEROES[heroIx], my = heroIx;
    $('hero').textContent = h.name;
    save.hero = h.id; store();
    await loadModel(h.id);
    if (my === heroIx) dress();
  };
  if (!isOpen(routeIx)) routeIx = 0;
  world.setRoute(ROUTES[routeIx]);
  await pick(heroIx);
  document.body.classList.add('ready');
  unlockAudio();
  void Promise.all(HEROES.map(h => loadModel(h.id))).then(() => world.setCrowd());
  world.onBang = () => { if (mode === 'feast') sfx.firework(); };

  const paintMenu = () => {
    const r = ROUTES[routeIx], open = isOpen(routeIx), before = ROUTES[routeIx - 1];
    $('route').textContent = r.name;
    $('level').ariaLabel = `trudność ${routeIx + 1} z ${ROUTES.length}`;   // trasy idą od najłatwiejszej do najtrudniejszej
    $('level').replaceChildren(...ROUTES.map((_, i) => Object.assign(document.createElement('i'), { className: i <= routeIx ? 'on' : '' })));
    $('intro').textContent = open ? r.intro
      : `Ta trasa otworzy się, gdy dobiegniesz ${before.to} albo wybiegasz na poprzedniej łącznie ${OPEN_BY_METERS} m. Masz już ${Math.floor(save.total[before.id] ?? 0)} m.`;
    ($('play') as HTMLButtonElement).disabled = !open;
    $('play').textContent = open ? 'Biegnij' : 'Jeszcze zamknięta';
    $('best').textContent = save.best[r.id] ? `Rekord ${Math.round(save.best[r.id]!)} m` : open ? 'Pierwszy bieg' : '';
    $('jar').textContent = save.berries ? `${jagody(save.berries)} w spiżarni` : 'Spiżarnia jeszcze pusta';
    $('mute').textContent = isMuted() ? 'Dźwięk: nie' : 'Dźwięk: tak';
    const g = gfxMode();
    $('gfx').textContent = `Obraz: ${g === 'auto' ? 'auto' : ['lekki', 'średni', 'pełny'][g]}`;
  };
  const chooseRoute = (i: number) => {
    routeIx = (i + ROUTES.length) % ROUTES.length;
    if (isOpen(routeIx)) { save.route = ROUTES[routeIx].id; store(); }
    const veil = $('veil');
    veil.classList.remove('go'); void veil.offsetWidth; veil.classList.add('go');
    paintMenu();
    setTimeout(() => world.setRoute(ROUTES[routeIx]), 240);   // krajobraz podmienia się pod śniegiem
  };
  const paintShop = () => {
    const s = SUITS[suitIx], mine = save.suits.includes(s.id), on = save.suit === s.id, short = s.price - save.berries, b = $<HTMLButtonElement>('s-do');
    $('s-name').textContent = s.name;
    $('s-price').textContent = on ? 'Goniec ma go na sobie' : mine ? 'Ten strój jest już twój' : `Cena: ${jagody(s.price)}`;
    $('s-jar').textContent = `W spiżarni: ${jagody(save.berries)}`;
    b.disabled = !mine && short > 0;
    b.textContent = on ? 'Zdejmij' : mine ? 'Załóż' : short > 0 ? `Brakuje ${short} ${short === 1 ? 'jagody' : 'jagód'}` : 'Kup';
  };
  const chooseSuit = (i: number) => { suitIx = (i + SUITS.length) % SUITS.length; dress(); paintShop(); };
  const openShop = () => { show('shop'); chooseSuit(Math.max(0, SUITS.findIndex(s => s.id === save.suit))); };
  const closeShop = () => { toMenu(); dress(); };
  /** Jeden przycisk: kup (i od razu załóż), załóż albo zdejmij. */
  const useSuit = () => {
    const s = SUITS[suitIx];
    if (!save.suits.includes(s.id)) {
      if (save.berries < s.price) return;
      save.berries -= s.price; save.suits.push(s.id); save.suit = s.id;
      sfx.chest();
    } else save.suit = save.suit === s.id ? 'none' : s.id;
    store(); paintShop();
  };
  const start = () => {
    if (mode === 'shop' || !isOpen(routeIx)) return;
    const route = ROUTES[routeIx];
    const veil = $('veil');
    veil.classList.remove('go'); void veil.offsetWidth; veil.classList.add('go');   // śnieg zasłania cięcie kamery
    sfx.whoosh();
    setTimeout(() => {
      world.setRoute(route);
      world.reset();
      met.clear(); paid = { m: 0, b: 0 }; had = save.berries;
      tip = ''; $('tip').className = '';
      run = new Run((Date.now() ^ (Math.random() * 1e9)) >>> 0, save.taught.length < 4, route);
      show('run');
      dress();   // w biegu tylko założony strój, nigdy oglądany
      drawHud(true);
      say('Biegnij!', 'Zima idzie za tobą');
    }, 260);
  };
  const toMenu = () => { world.reset(); wind(0); paintMenu(); show('menu'); };
  const pause = (on: boolean) => { if (on && mode === 'run') { show('pause'); wind(0); } else if (!on && mode === 'pause') show('run'); };

  function finish() {
    const r = run.route, m = Math.floor(run.m), record = m > (save.best[r.id] ?? 0), won = mode === 'feast', i = ROUTES.findIndex(q => q.id === r.id), wasOpen = i + 1 < ROUTES.length && isOpen(i + 1);
    save.best[r.id] = Math.max(save.best[r.id] ?? 0, m); save.total[r.id] = (save.total[r.id] ?? 0) + m - paid.m; save.berries += run.bag.berries - paid.b;
    paid = { m, b: run.bag.berries };   // po mecie można biec dalej, więc drugi raz liczy się tylko reszta
    if (run.delivered && !save.done.includes(r.id)) save.done.push(r.id);
    store();
    const next = ROUTES[i + 1], opened = !!next && isOpen(i + 1);
    $('end').classList.toggle('won', won);
    $('e-title').textContent = won ? 'Wieść doręczona' : 'Zima cię dogoniła';
    $('e-text').textContent = (won ? r.done : run.delivered ? `Wieść jest już doręczona, a ten kawałek ${r.past} był biegiem po rekord.` : `Goniec wraca ogrzać się w osadzie. Zostało ${r.goal - m} m ${r.to}.`)
      + (opened && !wasOpen ? ` Otworzyła się nowa trasa: ${next.name}.` : '');
    $('e-m').textContent = String(m);
    $('e-b').textContent = String(run.bag.berries);
    $('e-f').textContent = String(run.bag.spirits);
    $('e-rec').textContent = record ? 'Nowy rekord!' : `Rekord: ${Math.round(save.best[r.id]!)} m`;
    const can = newlyAffordable(had, save.berries, save.suits);
    $('e-suit').textContent = can.length ? `Stać cię na strój: ${can.map(s => s.name).join(', ')}` : '';
    $('next').hidden = !(opened && run.delivered);
    $('further').hidden = !won;
    $('again').hidden = !$('next').hidden && won;
    if (next) $('next').textContent = `Dalej: ${next.name}`;
    if (record) sfx.record();
    show('end');
  }

  let hud = '', pushAt = 0, feastT = 0, paid = { m: 0, b: 0 }, had = 0;   // had: jagody w spiżarni przed biegiem
  const met = new Set<string>();   // duchy spotkane w tym biegu: pełne objaśnienie tylko za pierwszym razem
  function drawHud(force = false) {
    const m = Math.floor(run.m), k = `${m}|${run.bag.berries}|${Math.ceil(run.storm)}|${run.power}${Math.ceil(run.powerLeft)}|${run.coat}`;
    $('heat').style.opacity = String(Math.min(1, run.heat * 1.15));
    if (k === hud && !force) return;
    hud = k;
    $('m').textContent = String(m);
    $('goal').textContent = run.delivered ? run.route.past : `${run.route.to} ${run.route.goal - m} m`;
    $('b').textContent = String(run.bag.berries);
    const near = Math.max(0, 1 - run.storm / run.route.gap);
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
      case 'zone': {
        const flood = e.zone.kind === 'flood', first = !met.has(e.zone.kind);
        met.add(e.zone.kind);
        if (e.zone.kind === 'house') { sfx.creak(); return say('Domowik podbiera jagody', first ? 'Zostaw mu miskę przy kapliczce' : '', 'gold'); }
        if (flood) sfx.splash(); else sfx.noon();
        return flood ? say('Wodnik podnosi wodę', first ? 'Biegnij po kładkach, zanim utoną' : '', 'water') : say('Południca krąży nad łanem', first ? 'Biegnij od cienia do cienia' : '', 'gold');
      }
      case 'steal': return sfx.click();
      case 'zonehit': if (e.zone.kind === 'house') { sfx.drop(); return say('Domowik zwiał z garścią jagód', 'Następnym razem podbiegnij do kapliczki'); } sfx.hit(); navigator.vibrate?.(80); if (e.zone.kind === 'flood') { sfx.splash(); return say('Chlup!', 'Zima jest bliżej', 'cold'); } return say('Południca cię dopadła', 'Zima jest bliżej', 'cold');
      case 'zonepass': sfx.chest(); if (e.zone.kind === 'house') say('Domowik najadł się i pomaga', 'Przez chwilę jagody same lecą do ręki', 'gold'); return;
      case 'loop': sfx.leszy(); return say('Kręcisz się w kółko', 'Leszy zawrócił cię na ten sam rozstaj', 'moss');
      case 'push': sfx.fern(); pushAt = performance.now(); return say('Zima zostaje w tyle', `Leszy zatrzymał ją o ${T.coatPush} metrów`, 'gold');
      case 'chest': sfx.chest(); return say(POWER[e.power][0], POWER[e.power][1], 'gold');
      case 'mark': sfx.bigcoin(); if (run.m < run.route.goal || run.delivered) say(`${Math.round(run.m / T.mark) * T.mark} m`, '', 'gold'); return;
      case 'delivered': {
        sfx.fanfare();
        feastT = 0; wind(0);
        $('frost').style.opacity = $('heat').style.opacity = '0'; $('say').className = ''; $('tip').className = '';
        navigator.vibrate?.([80, 60, 80, 60, 200]);
        const v = $('veil'); v.classList.remove('gold'); void v.offsetWidth; v.classList.add('gold');
        return show('feast');
      }
      case 'final': sfx.horn(); return say('Widać już bramę!', 'Ostatnia prosta', 'gold');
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
    if (mode === 'shop') { if (e.code === 'Escape') closeShop(); else if (KEYS[e.code] === 'left') chooseSuit(suitIx - 1); else if (KEYS[e.code] === 'right') chooseSuit(suitIx + 1); return; }
    if (e.code === 'Escape' || e.code === 'KeyP') return pause(mode === 'run');
    if (mode === 'run') { const a = KEYS[e.code]; if (a) { e.preventDefault(); if (!e.repeat) act(a); } }
    else if (e.code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) { if (mode === 'pause') pause(false); else start(); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

  const on = (id: string, f: () => void) => $(id).addEventListener('click', () => { sfx.click(); f(); ($(id) as HTMLButtonElement).blur(); });
  on('play', start); on('again', start); on('home', toMenu); on('quit', toMenu);
  on('resume', () => pause(false)); on('stop', () => pause(true));
  on('prev', () => void pick(heroIx - 1)); on('nxt', () => void pick(heroIx + 1));
  on('rprev', () => chooseRoute(routeIx - 1)); on('rnxt', () => chooseRoute(routeIx + 1));
  on('shopb', openShop); on('s-back', closeShop); on('s-do', useSuit);
  on('sprev', () => chooseSuit(suitIx - 1)); on('snxt', () => chooseSuit(suitIx + 1));
  on('further', () => { world.leaveFeast(); show('run'); drawHud(true); say('Biegnij dalej!', 'Teraz liczy się rekord'); });
  on('next', () => { chooseRoute(routeIx + 1); start(); });
  on('mute', () => { setMuted(!isMuted()); paintMenu(); });
  on('gfx', () => { const order: GfxMode[] = ['auto', 0, 1, 2]; setGfx(order[(order.indexOf(gfxMode()) + 1) % 4]); paintMenu(); });

  let last = performance.now();
  function loop(now: number) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (mode === 'menu' || mode === 'shop') return world.menu(dt, mode === 'shop');
    if (mode === 'pause') return world.frame(run, 0);
    if (mode === 'feast' || (mode === 'end' && $('end').classList.contains('won'))) {
      world.feast(run, dt);
      if (mode === 'feast' && (feastT += dt) > 4.6) finish();
      return;
    }
    if (mode === 'run') {
      for (const e of run.update(dt)) react(e);
      if (mode !== 'run') return world.frame(run, dt);
      drawHud(); teach();
      wind(Math.max(0, 1 - run.storm / run.route.gap));
      if (run.over && (endT -= dt) <= 0) finish();
    }
    world.frame(run, dt);
  }
  toMenu();
  requestAnimationFrame(loop);
  if (params.has('test')) Object.assign(window, { __game: { world, stats, act, start, chooseRoute, get run() { return run; }, get mode() { return mode; } } });
}
main().catch(e => { console.error(e); $('load').textContent = 'Nie udało się wczytać gry. Odśwież stronę.'; });
