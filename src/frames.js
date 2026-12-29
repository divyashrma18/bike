import { texture, loadImage } from './stage.js';

// A clip as numbered images. Loads coarse to fine, so scrubbing works early.
export function createSequence(dir, count, step = 1) {
  const n = Math.ceil(count / step);
  const imgs = new Array(n).fill(null);
  let tex = null, shown = -1;

  async function load() {
    const order = [], seen = new Set();
    for (const s of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += s) if (!seen.has(i)) { seen.add(i); order.push(i); }
    let next = 0;
    const worker = async () => {
      while (next < order.length) {
        const i = order[next++];
        const img = await loadImage(`${dir}/${String(i * step + 1).padStart(4, '0')}.webp`);
        if (img) { await img.decode().catch(() => {}); imgs[i] = img; }
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
  }

  return {
    load,
    at(t) {
      const want = Math.round(Math.min(Math.max(t, 0), 1) * (n - 1));
      let best = -1;
      for (let d = 0; d < n && best < 0; d++) best = imgs[want - d] ? want - d : imgs[want + d] ? want + d : -1;
      if (best < 0) return null;
      if (best !== shown) {
        shown = best;
        if (!tex) tex = texture(imgs[best]);
        else { tex.image = imgs[best]; tex.needsUpdate = true; }
      }
      return tex;
    },
  };
}
