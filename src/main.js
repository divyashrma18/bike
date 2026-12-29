import '@fontsource/big-shoulders-display/latin-800.css';
import '@fontsource/big-shoulders-display/latin-900.css';
import '@fontsource-variable/hanken-grotesk';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { createStage, loadImage, texture } from './stage.js';
import { createSequence } from './frames.js';
import { createEngineSound } from './sound.js';
import { createEmbers } from './embers.js';
import { createBuild } from './custom.js';
import { createPanel } from './panel.js';
import { createWords } from './words.js';

gsap.registerPlugin(ScrollTrigger);
if (!location.hash) history.scrollRestoration = 'manual';

const FRAMES = 96;
const $ = (s) => document.querySelector(s);
const clamp = (x) => Math.min(Math.max(x, 0), 1);
const span = (a, b, x) => clamp((x - a) / (b - a));
const smooth = (a, b, x) => { const t = span(a, b, x); return t * t * (3 - 2 * t); };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- scrolling ---- */
const film = $('#film');
document.querySelectorAll('.anchor').forEach((a) => { a.style.top = `calc((100% - 100vh) * ${a.dataset.p})`; });
const lenis = new Lenis({ lerp: still ? 1 : 0.085, anchors: { duration: still ? 0 : 2.4 } });
lenis.on('scroll', ScrollTrigger.update);
let p = 0;
ScrollTrigger.create({ trigger: film, start: 'top top', end: 'bottom bottom', onUpdate: (s) => { p = s.progress; }, onRefresh: (s) => { p = s.progress; } });

/* ---- sound ---- */
const engine = createEngineSound();
const soundButton = $('#sound');
async function setSound(want) {
  const on = await engine.toggle(want);
  soundButton.setAttribute('aria-pressed', on);
  soundButton.textContent = on ? 'Sound on' : 'Sound off';
  $('#hint span').hidden = on;
}
soundButton.addEventListener('click', () => setSound());
// Browsers only allow audio after a click, so the dark screen listens for one.
$('.stage').addEventListener('click', (e) => { if (p < 0.4 && !engine.on && !e.target.closest('a')) setSound(true); });

/* ---- sections below the film ---- */
const video = $('#road video');
new IntersectionObserver(([e]) => { if (e.isIntersecting && !still) video.play().catch(() => {}); else video.pause(); }).observe(video);

// Where the engine sits in each clip: [time, x, y (down), radius]. Heat rises from here.
const PULL = [[0, .50, .55, .40], [.125, .45, .55, .32], [.25, .49, .55, .23], [.375, .48, .56, .16], [.5, .475, .49, .13], [.75, .47, .49, .11], [1, .47, .49, .11]];
const ORBIT = [[0, .47, .49, .11], [.25, .484, .46, .12], [.375, .50, .47, .125], [.5, .53, .50, .13], [.75, .547, .49, .13], [1, .547, .49, .13]];
const track = (keys, t) => {
  let i = 1;
  while (i < keys.length - 1 && t > keys[i][0]) i++;
  const a = keys[i - 1], b = keys[i], k = clamp((t - a[0]) / (b[0] - a[0]));
  return [1, 2, 3].map((n) => a[n] + (b[n] - a[n]) * k);
};

const nav = $('#nav');
const links = [...nav.querySelectorAll('nav a')];
const timed = [...document.querySelectorAll('[data-in]')].map((el) => ({ el, a: +el.dataset.in, b: +el.dataset.out }));
const facts = [...document.querySelectorAll('.facts li')];
const flag = (el, on) => { if (el.classList.contains('on') !== on) el.classList.toggle('on', on); };

async function boot() {
  const stage = createStage($('#gl'));
  const embers = createEmbers($('#embers'));
  const u = stage.u;
  const phone = innerWidth < 700;

  const [cold, hot, reveal] = await Promise.all([
    loadImage('/stills/engine_cold.webp'), loadImage('/stills/engine_hot.webp'), loadImage('/stills/reveal.webp'),
    document.fonts.load('900 100px "Big Shoulders Display"', 'FEEL THE HEAT.'),
  ]);
  if (cold) u.uCold.value = texture(cold);
  if (hot) u.uHot.value = texture(hot);
  const revealTex = reveal && texture(reveal);

  const pull = createSequence('/frames/reveal', FRAMES, phone ? 2 : 1);
  const orbit = createSequence('/frames/orbit', FRAMES, phone ? 2 : 1);
  pull.load().then(() => orbit.load());

  const poster = await loadImage('/stills/road.webp');
  const build = await createBuild(still);
  const custom = createPanel($('#custom'), { slot: $('.bike'), image: build.canvas, engine: [.546, .50, .13], still });
  // on the road the wind carries the heat back, over the headline
  const road = createPanel($('#road'), { slot: video, image: poster || build.canvas, live: video, engine: [.55, .56, .14], wind: [-1, .42], focus: innerWidth < innerHeight ? .68 : .5, still });

  // film copy, drawn by the shader so it bends too
  const words = createWords();
  const groups = timed.map((t) => ({ ...t, els: [...t.el.querySelectorAll('[data-heated]')] }));
  groups.forEach((c) => c.els.forEach((el) => el.classList.add('heated')));
  let drawn = null;

  const resize = () => { stage.resize(); embers.resize(); drawn = null; };
  resize();
  addEventListener('resize', resize);

  let heat = 0, woke = 0;
  gsap.ticker.lagSmoothing(0);
  gsap.ticker.add((time, ms) => {
    lenis.raf(time * 1000);
    const dt = Math.min(ms / 1000, 0.1);
    const below = scrollY - (film.offsetHeight - innerHeight); // > 0 once past the film

    // UI state
    timed.forEach(({ el, a, b }) => flag(el, p >= a && p < b));
    const navOn = p > 0.24;
    if (nav.inert === navOn) { nav.inert = !navOn; flag(nav, navOn); }
    const here = below > innerHeight * 1.5 ? 3 : below > innerHeight * 0.5 ? 2 : p > 0.86 ? 1 : p > 0.56 ? 0 : -1;
    links.forEach((l, i) => l.classList.toggle('here', i === here));
    flag($('#hint'), woke > 0.8 && p < 0.02);

    // engine sound: idle in the dark, full revs at the burst, back to idle, silent further down
    const burst = Math.sin(Math.PI * span(0.355, 0.45, p)) ** 2;
    const revs = clamp(heat * 0.45 + burst * 0.75 + Math.min(Math.abs(lenis.velocity) / 160, 0.25) * (p < 0.5 ? 1 : 0.3));
    engine.set(p > 0.5 ? revs * 0.6 : revs, below > innerHeight * 0.6 ? 0 : (0.22 + 0.45 * heat + 0.3 * burst) * Math.max(woke, 0.25) * (1 - 0.6 * smooth(0.5, 0.75, p)));

    // the engine never goes cold; scrolling hard works it harder
    const work = 0.85 + 0.15 * Math.min(Math.abs(lenis.velocity) / 40, 1);
    if (build.tick(dt)) custom.repaint();
    custom.tick(time, dt, work);
    road.tick(time, dt, work);

    if (below > innerHeight) return; // film is off screen

    // waking up is timed, everything after is scrolled
    woke = p > 0.03 || still ? Math.min(woke + dt * 1.5, 1) : clamp(woke + (time > 0.7 ? dt / 3.6 : 0));

    // metal takes on heat fast and gives it back slowly
    const speed = Math.min(Math.abs(lenis.velocity) / 60, 1);
    const target = p < 0.42 ? clamp(0.10 * woke + 0.95 * smooth(0.01, 0.34, p) + speed * 0.12) : 0.6 * (1 - smooth(0.45, 0.8, p));
    heat += (target - heat) * (1 - Math.exp(-dt * (target > heat ? 4 : 0.9)));

    u.uTime.value = time;
    u.uWake.value = woke * woke * (3 - 2 * woke);
    u.uHeat.value = heat;
    const lean = smooth(0.56, 0.64, p) * (1 - smooth(0.74, 0.84, p)); // make room for the headline
    u.uHaze.value = still ? 0 : heat * (1 - 0.88 * smooth(0.44, 0.58, p));
    u.uBurst.value = still ? 0 : burst;
    u.uFilm.value = smooth(0.375, 0.415, p);
    u.uTextIn.value = smooth(0.10, 0.20, p);
    u.uSettle.value = still ? 1 : smooth(0.13, 0.26, p);
    u.uTextOut.value = smooth(0.335, 0.385, p);
    u.uDim.value = smooth(0.11, 0.2, p) * (1 - smooth(0.33, 0.385, p));

    const shake = still || p > 0.5 ? 0 : (0.0006 * woke + 0.0012 * heat + 0.005 * burst);
    u.uShake.value.set(Math.sin(time * 71) * shake, Math.sin(time * 83 + 1) * shake);

    stage.fit(u.uFitEngine.value, { zoom: 1.16 - 0.10 * woke + 0.10 * smooth(0, 0.36, p) - 0.16 * smooth(0.33, 0.40, p), y: 0.45, show: 0.58 });
    const wide = smooth(0.44, 0.58, p);
    const f = stage.fit(u.uFitFrame.value, stage.view.portrait
      ? { show: 0.52 + 0.36 * wide, ox: 0.06 * lean, oy: 0.54 * wide }
      : { zoom: 1 + 0.05 * smooth(0.58, 0.74, p) * (1 - smooth(0.74, 0.88, p)), x: 0.6, y: 0.4, ox: -0.095 * lean });

    const tex = p < 0.74 ? (p > 0.6 && revealTex && !pull.at(1) ? revealTex : pull.at(span(0.395, 0.60, p)))
      : orbit.at(span(0.74, 0.90, p)) || revealTex;
    if (tex) u.uFrame.value = tex;

    const at = p < 0.74 ? track(PULL, span(0.395, 0.60, p)) : track(ORBIT, span(0.74, 0.90, p));
    const [ex, ey] = stage.pin(f, at[0], at[1]);
    u.uEngine.value.set(ex / stage.view.w, 1 - ey / stage.view.h, at[2] / f.y);
    u.uWind.value.set(-1.1 * lean, 1).normalize(); // drifts across the headline, then rises straight
    u.uPlume.value = still ? 0 : work * (p < 0.40 ? 0.45 * smooth(0.2, 0.9, heat) : smooth(0.40, 0.62, p) * 0.55 + 0.45);

    if (p > 0.85 && !stage.view.portrait) {
      facts.forEach((li) => {
        const [x, y] = stage.pin(f, +li.dataset.x, +li.dataset.y);
        const len = -li.dataset.dy * stage.view.h;
        li.style.left = `${x}px`; li.style.top = `${y - len}px`;
        li.style.setProperty('--len', `${len}px`);
      });
    }
    const group = groups.find((c) => p >= c.a && p < c.b);
    if (group && drawn !== group) {
      u.uCopy.value = words.draw(group.els, $('#gl').getBoundingClientRect(), stage.view.dpr);
      drawn = group;
    }
    u.uCopyOn.value = still ? +!!group : clamp(u.uCopyOn.value + (group ? dt / 1.1 : -dt / 0.35));

    if (!still) embers.draw(dt, p < 0.5 ? smooth(0.45, 1, heat) + burst * 2 : 0, time);
    stage.render();
    if (import.meta.env.DEV) window.__fb = { build, p, heat, woke, lenis, frames: (window.__fb?.frames ?? 0) + 1 };
  });
  ScrollTrigger.refresh();
}
boot();
