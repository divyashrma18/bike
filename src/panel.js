import * as THREE from 'three';
import { texture } from './stage.js';
import { createWords } from './words.js';
import { heatGLSL } from './heat.glsl.js';
import { vert } from './shader.js';

const IMG = 16 / 9;
const frag = `
  precision highp float;
  varying vec2 vUv;
  uniform sampler2D uImage, uWords;
  uniform vec4 uFit;
  uniform float uOn, uFloat;
  ${heatGLSL}
  void main() {
    vec3 h = plume(vUv);
    vec2 bend = heatBend(h);
    vec2 i = (vUv + bend * 0.75 - 0.5) * uFit.xy + 0.5 + uFit.zw;
    vec3 col = texture2D(uImage, clamp(i, 0.0, 1.0)).rgb;
    vec2 e = smoothstep(vec2(0.0), vec2(0.02, 0.14), i) * smoothstep(vec2(0.0), vec2(0.02, 0.14), 1.0 - i);
    col *= mix(1.0, e.x * e.y, uFloat);
    col *= 1.0 - uFloat * 0.94 * (1.0 - smoothstep(0.28, 0.50, vUv.y)); // phones: quiet ground under the copy
    col = warm(col, h, vUv);
    vec4 w = ink(uWords, vUv, bend * 1.35, uOn);
    col = mix(col, w.rgb, w.a);
    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 128.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;

// A section whose picture and headline are both seen through engine heat.
// engine: [x, y, radius] in the picture, y down, radius as a share of its height.
export function createPanel(section, { slot, image, live, engine, wind = [0, 1], focus = 0.5, still }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'heat';
  canvas.setAttribute('aria-hidden', 'true');
  section.prepend(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

  const v = (value) => ({ value });
  const dir = new THREE.Vector2(...wind).normalize();
  const u = {
    uImage: v(texture(image)), uWords: v(null), uFit: v(new THREE.Vector4(1, 1, 0, 0)), uOn: v(still ? 1 : 0), uFloat: v(0),
    uRes: v(new THREE.Vector2(1, 1)), uTime: v(0), uEngine: v(new THREE.Vector3()), uWind: v(dir), uPlume: v(0),
  };
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: u, depthTest: false }));
  quad.frustumCulled = false;
  scene.add(quad);

  const words = createWords();
  const heated = [...section.querySelectorAll('[data-heated]')];
  heated.forEach((el) => el.classList.add('heated'));
  let visible = false, share = 0;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; share = e.intersectionRatio; }, { threshold: [0, 0.1, 0.35, 0.5, 1] }).observe(section);

  function resize() {
    const c = canvas.getBoundingClientRect(), r = slot.getBoundingClientRect();
    if (!c.width || !c.height) return;
    const dpr = Math.min(devicePixelRatio || 1, c.width < 700 ? 1.5 : 1.75);
    renderer.setPixelRatio(dpr);
    renderer.setSize(c.width, c.height, false);
    u.uRes.value.set(c.width, c.height);
    // the picture covers its slot, as object-fit: cover would
    const ih = Math.max(r.width / IMG, r.height), iw = ih * IMG;
    const cx = r.left - c.left + r.width / 2 + (0.5 - focus) * (iw - r.width);
    const cy = r.top - c.top + r.height / 2;
    const sx = c.width / iw, sy = c.height / ih;
    u.uFit.value.set(sx, sy, (0.5 - cx / c.width) * sx, (cy / c.height - 0.5) * sy);
    u.uFloat.value = c.width < c.height ? 1 : 0;
    u.uEngine.value.set((cx + (engine[0] - 0.5) * iw) / c.width, 1 - (cy + (engine[1] - 0.5) * ih) / c.height, (engine[2] * ih) / c.height);
    u.uWords.value = words.draw(heated, c, dpr);
  }
  resize();
  new ResizeObserver(resize).observe(section);

  return {
    repaint() { u.uImage.value.needsUpdate = true; },
    tick(time, dt, heat) {
      if (!visible) return;
      if (share > 0.3 && u.uOn.value < 1) u.uOn.value = Math.min(u.uOn.value + dt / 1.3, 1);
      u.uTime.value = time;
      u.uPlume.value = still ? 0 : heat;
      if (live) {
        if (live.readyState >= 2 && !live.paused) {
          if (u.uImage.value.image !== live) { u.uImage.value.dispose(); u.uImage.value = new THREE.VideoTexture(live); u.uImage.value.colorSpace = THREE.NoColorSpace; }
        }
      }
      renderer.render(scene, camera);
    },
  };
}
