import { heatGLSL } from './heat.glsl.js';

export const vert = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const frag = `
  precision highp float;
  uniform sampler2D uCold, uHot, uFrame, uText, uCopy;
  uniform float uCopyOn;
  uniform vec4  uFitEngine, uFitFrame;  // scale.xy, offset.xy: screen -> image
  uniform float uWake, uHeat, uHaze, uBurst, uFilm;
  uniform float uTextIn, uSettle, uTextOut, uDim;
  uniform vec2  uShake;
  varying vec2 vUv;

  ${heatGLSL}

  // Air over hot tarmac: thin, wide ripples racing upward, plus one slow swell.
  vec2 shimmer(vec2 p, float t) {
    float a = noise(vec2(p.x * 5.0, p.y * 34.0 - t * 7.0)) - 0.5;
    float b = noise(vec2(p.x * 11.0 + 7.0, p.y * 62.0 - t * 12.0)) - 0.5;
    float c = noise(vec2(p.x * 2.2, p.y * 5.0 - t * 1.5)) - 0.5;
    return vec2(a * 0.8 + b * 0.35 + c * 1.1, a * 0.5 + b * 0.3 + c * 0.4);
  }

  vec2 fit(vec2 uv, vec4 f) { return (uv - 0.5) * f.xy + 0.5 + f.zw; }
  float inside(vec2 uv) {
    vec2 e = smoothstep(vec2(0.0), vec2(0.07, 0.10), uv) * smoothstep(vec2(0.0), vec2(0.07, 0.10), 1.0 - uv);
    return e.x * e.y;
  }

  void main() {
    vec2 p = vec2(vUv.x * uRes.x / uRes.y, vUv.y);
    vec2 air = shimmer(p, mod(uTime, 500.0));
    float body = 0.35 + 0.65 * smoothstep(0.0, 0.45, vUv.y);
    vec2 bend = air * (0.0075 * uHaze * body + 0.022 * uBurst);
    vec3 h = plume(vUv);
    vec2 rise = heatBend(h);
    vec2 uv = vUv + bend + rise * 0.75 + uShake;

    // the engine: every part has its own temperature, so heat spreads from the ports
    vec2 e = fit(uv, uFitEngine);
    vec3 cold = texture2D(uCold, e).rgb;
    vec3 hot  = texture2D(uHot, e).rgb;
    float lead = clamp((hot.r - max(cold.r, hot.b)) * 1.7, 0.0, 1.0);
    float grain = noise(e * vec2(16.0, 9.0)) * 0.16;
    float k = smoothstep(0.0, 1.0, uHeat * 2.0 - (1.0 - lead) * 0.84 - grain);
    // metal goes dull red before it goes orange
    vec3 first = hot * mix(vec3(1.0), vec3(0.95, 0.30, 0.14), lead * (1.0 - k));
    vec3 engine = mix(cold * mix(1.0, 0.55, lead * smoothstep(0.0, 0.5, k)), first, k);
    engine += hot * lead * k * (0.18 + 0.10 * sin(uTime * 23.0) * sin(uTime * 7.3)) * uHeat;
    // waking: light finds the edges first, then the masses
    float lum = max(cold.r, max(cold.g, cold.b));
    engine *= smoothstep(1.0 - uWake * 1.35, 1.35 - uWake * 1.35, lum + 0.3 * uWake) * uWake;
    if (uFitEngine.y > 1.001) engine *= inside(e); // phones: image floats in black

    vec2 f = fit(uv, uFitFrame);
    vec3 film = texture2D(uFrame, clamp(f, 0.0, 1.0)).rgb * inside(f);
    film = warm(film, h, vUv);
    vec3 col = mix(engine, film, uFilm);
    col *= 1.0 - uDim * 0.62;
    col += vec3(0.85, 0.30, 0.08) * uBurst * (0.20 + 0.30 * smoothstep(0.9, 0.0, vUv.y));

    // headline: condenses out of the heat, then sharpens as the air settles
    if (uTextIn > 0.001 && uTextOut < 0.999) {
      float loose = 1.0 - uSettle;
      float a = 0.0;
      // a soft column of rising copies while loose, one crisp copy once settled
      float drift = mod(uTime, 500.0);
      float spread = loose + uTextOut * 1.6;
      for (int i = 0; i < 12; i++) {
        float s = (float(i) + hash(gl_FragCoord.xy + float(i))) / 12.0;
        vec2 q = vec2(noise(vec2(p.x * 3.0 + 9.0, p.y * 6.0 - drift * 1.3 - s * 0.7)) - 0.5,
                      noise(vec2(p.x * 4.0, p.y * 5.0 - drift * 1.6 - s * 0.7)) - 0.75 * s);
        a += texture2D(uText, vUv + bend * 0.6 + rise * 1.1 + q * vec2(0.035, 0.085) * spread).a;
      }
      a /= 12.0;
      float wisp = noise(p * vec2(4.0, 9.0) - vec2(0.0, uTime * 1.2));
      a *= smoothstep(0.0, 0.55, uTextIn * 1.55 - wisp) * (1.0 - uTextOut);
      vec3 ember = mix(vec3(0.95, 0.30, 0.07), vec3(1.0, 0.58, 0.25), wisp);
      float g = smoothstep(0.36, 0.60, vUv.y);
      vec3 ink = mix(mix(vec3(0.85, 0.36, 0.15), vec3(0.95, 0.94, 0.92), g), ember, loose * 0.85);
      col = mix(col, ink, a) + ember * a * loose * 0.35;
    }

    if (uCopyOn > 0.001) {
      vec4 w = ink(uCopy, vUv, bend + rise * 1.35, uCopyOn);
      col = mix(col, w.rgb, w.a);
    }

    col += (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) / 128.0;
    gl_FragColor = vec4(col, 1.0);
  }
`;
