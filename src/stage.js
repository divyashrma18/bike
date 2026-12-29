import * as THREE from 'three';
import { vert, frag } from './shader.js';

const IMG = 16 / 9;

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the shader writes file colours as they are

  const black = texture(new ImageData(1, 1));
  const v = (value) => ({ value });
  const u = {
    uCold: v(black), uHot: v(black), uFrame: v(black), uText: v(black), uCopy: v(black),
    uRes: v(new THREE.Vector2(1, 1)),
    uFitEngine: v(new THREE.Vector4(1, 1, 0, 0)), uFitFrame: v(new THREE.Vector4(1, 1, 0, 0)),
    uTime: v(0), uWake: v(0), uHeat: v(0), uHaze: v(0), uBurst: v(0), uFilm: v(0),
    uTextIn: v(0), uSettle: v(0), uTextOut: v(0), uDim: v(0),
    uShake: v(new THREE.Vector2()), uCopyOn: v(0),
    uEngine: v(new THREE.Vector3(0.5, 0.4, 0.3)), uWind: v(new THREE.Vector2(0, 1)), uPlume: v(0),
  };
  const scene = new THREE.Scene();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, depthTest: false }));
  quad.frustumCulled = false;
  scene.add(quad);
  const camera = new THREE.Camera();
  const view = { w: 1, h: 1, dpr: 1, portrait: false };

  const words = document.createElement('canvas');
  function drawText() {
    const W = Math.round(view.w * view.dpr), H = Math.round(view.h * view.dpr);
    words.width = W; words.height = H;
    const g = words.getContext('2d');
    const lines = view.portrait ? ['FEEL', 'THE', 'HEAT.'] : ['FEEL THE HEAT.'];
    let px = 400;
    g.font = `900 ${px}px "Big Shoulders Display"`;
    px *= Math.min((W * 0.9) / Math.max(...lines.map((l) => g.measureText(l).width)), (H * 0.62) / (lines.length * px * 0.8));
    g.font = `900 ${px}px "Big Shoulders Display"`;
    g.fillStyle = '#fff'; g.textAlign = 'center';
    const cap = g.measureText('H').actualBoundingBoxAscent, lead = cap * 1.12;
    const top = H / 2 - (lead * (lines.length - 1) + cap) / 2;
    lines.forEach((l, i) => g.fillText(l, W / 2, top + cap + i * lead));
    u.uText.value.dispose();
    u.uText.value = texture(words);
  }

  return {
    u, view,
    resize() {
      view.w = canvas.clientWidth; view.h = canvas.clientHeight;
      view.dpr = Math.min(devicePixelRatio || 1, view.w < 700 ? 1.5 : 1.75);
      view.portrait = view.w < view.h;
      renderer.setPixelRatio(view.dpr);
      renderer.setSize(view.w, view.h, false);
      u.uRes.value.set(view.w, view.h);
      drawText();
    },
    // zoom about (x, y) in the image. show: how much of the image width a phone must keep in view.
    fit(target, { zoom = 1, x = 0.5, y = 0.5, ox = 0, oy = 0, show = 0 } = {}) {
      const rs = view.w / view.h;
      let sx = rs > IMG ? 1 : rs / IMG, sy = rs > IMG ? IMG / rs : 1;
      if (sx < show) { sy *= show / sx; sx = show; }
      const z = 1 / zoom;
      target.set(sx * z, sy * z, (x - 0.5) * (1 - z) + ox, (y - 0.5) * (1 - z) + oy);
      return target;
    },
    // image point (y down) -> CSS pixels, for labels pinned to the bike
    pin(f, x, y) {
      return [((x - 0.5 - f.z) / f.x + 0.5) * view.w, (0.5 - (0.5 - y - f.w) / f.y) * view.h];
    },
    render: () => renderer.render(scene, camera),
  };
}

export function texture(source) {
  const t = new THREE.Texture(source);
  t.colorSpace = THREE.NoColorSpace;
  t.generateMipmaps = false;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
