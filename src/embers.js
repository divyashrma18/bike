// Sparse sparks drifting up off the hot metal.
export function createEmbers(canvas) {
  const g = canvas.getContext('2d');
  const bits = [];
  let w = 1, h = 1, owed = 0, dirty = false;
  return {
    resize() { w = canvas.width = canvas.clientWidth; h = canvas.height = canvas.clientHeight; },
    draw(dt, rate, time) {
      const max = w < 700 ? 30 : 60;
      owed += dt * rate * 26;
      while (owed > 1) {
        owed--;
        if (bits.length < max) bits.push({ x: w * (0.12 + Math.random() * 0.76), y: h * (0.75 + Math.random() * 0.3), v: 50 + Math.random() * 130, r: 0.6 + Math.random() * 1.5, life: 1, s: Math.random() * 99, d: 0.25 + Math.random() * 0.4 });
      }
      if (!bits.length && !dirty) return;
      g.clearRect(0, 0, w, h);
      dirty = bits.length > 0;
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.life -= dt * b.d;
        if (b.life <= 0) { bits.splice(i, 1); continue; }
        b.y -= b.v * dt;
        b.x += Math.sin(time * 1.7 + b.s) * 26 * dt;
        g.fillStyle = `rgb(${120 + 135 * b.life} ${30 + 110 * b.life * b.life} 20 / ${Math.min(b.life * 1.6, 1)})`;
        g.beginPath(); g.arc(b.x, b.y, b.r * (0.4 + b.life * 0.6), 0, 7); g.fill();
      }
    },
  };
}
