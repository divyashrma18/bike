import { loadImage } from './stage.js';

const ORDER = ['wheels-laced', 'paint-ember', 'paint-steel', 'finish-black', 'seat-tan'];
const W = 1920, H = 1080, WIPE = 0.75;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

// Each option is a transparent layer over the base bike, painted into one canvas.
// Old and new parts wipe across together, front edge to front edge.
export async function createBuild(still) {
  const form = document.querySelector('#options');
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  const base = await loadImage('/custom/base.webp');
  const layers = ORDER.map((name) => ({ name, img: null, from: 0, to: 0, t: 1 })); // from/to: the visible span

  const wanted = () => new FormData(form);
  let dirty = true;
  function choose(instant) {
    const now = wanted();
    for (const l of layers) {
      const [group, value] = l.name.split('-');
      const on = now.get(group) === value;
      if (on !== !!l.on) { l.on = on; l.t = instant || still ? 1 : 0; dirty = true; }
    }
  }
  choose(true);
  form.addEventListener('change', () => choose(false));
  layers.forEach(async (l) => { l.img = await loadImage(`/custom/${l.name}.webp`); dirty = true; });

  function paint() {
    g.globalAlpha = 1;
    if (base) g.drawImage(base, 0, 0, W, H); else { g.fillStyle = '#050505'; g.fillRect(0, 0, W, H); }
    for (const l of layers) {
      if (!l.img || (!l.on && l.t >= 1)) continue;
      const edge = ease(l.t) * W;
      const a = l.on ? 0 : edge, b = l.on ? edge : W; // arriving fills from the left, leaving empties from the left
      if (b - a < 1) continue;
      g.save(); g.beginPath(); g.rect(a, 0, b - a, H); g.clip();
      g.drawImage(l.img, 0, 0, W, H); g.restore();
    }
  }
  paint();
  return {
    canvas,
    get state() { return layers.filter((l) => l.on).map((l) => l.name); },
    // true when the picture changed and needs uploading again
    tick(dt) {
      let moving = false;
      for (const l of layers) if (l.t < 1) { l.t = Math.min(l.t + dt / WIPE, 1); moving = true; }
      if (!moving && !dirty) return false;
      dirty = false;
      paint();
      return true;
    },
  };
}
