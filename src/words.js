import { texture } from './stage.js';

// Copies real page text into a canvas, exactly where the browser laid it out,
// so a shader can bend it. The page text stays in place, invisible, and keeps
// working for screen readers, selection and search.
export function createWords() {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  let tex = null;
  return {
    draw(els, frame, dpr) {
      const W = Math.max(1, Math.round(frame.width * dpr)), H = Math.max(1, Math.round(frame.height * dpr));
      if (!tex || canvas.width !== W || canvas.height !== H) {
        tex?.dispose();
        canvas.width = W; canvas.height = H;
        tex = texture(canvas);
        tex.premultiplyAlpha = true;
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, frame.width, frame.height);
      g.textBaseline = 'alphabetic';
      const range = document.createRange();
      for (const el of els) {
        const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        while (walk.nextNode()) {
          const node = walk.currentNode, s = getComputedStyle(node.parentElement);
          g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
          if ('letterSpacing' in g) g.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing;
          g.fillStyle = s.getPropertyValue('--ink').trim() || '#F2F0EA';
          for (const m of node.data.matchAll(/\S+/g)) {
            range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
            const r = range.getBoundingClientRect();
            const word = s.textTransform === 'uppercase' ? m[0].toUpperCase() : m[0];
            g.fillText(word, r.left - frame.left, r.top - frame.top + g.measureText(word).fontBoundingBoxAscent);
          }
        }
      }
      tex.needsUpdate = true;
      return tex;
    },
  };
}
