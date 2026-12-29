// Heat streaming off the engine. Shared by the film and the sections below it.
// Everything drawn through it bends: photo, video and headlines alike.
export const heatGLSL = `
  uniform vec2  uRes;
  uniform float uTime;
  uniform vec3  uEngine;   // centre on screen (0..1, y up), radius as a share of screen height
  uniform vec2  uWind;     // unit direction the hot air travels: (0,1) is straight up
  uniform float uPlume;    // 0..1 strength

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }

  // x: how much heat is here, y: distance across the stream, z: distance along it
  vec3 plume(vec2 uv) {
    vec2 d = (uv - uEngine.xy) * vec2(uRes.x / uRes.y, 1.0);
    float r = uEngine.z;
    float along = dot(d, uWind), across = dot(d, vec2(uWind.y, -uWind.x));
    float t = mod(uTime, 600.0);
    across += (noise(vec2(along * 3.0 - t * 0.5, 4.0)) - 0.5) * 0.35 * max(along, 0.0); // the column sways
    float width = r * 1.25 + max(along, 0.0) * 0.55;
    float m = exp(-pow(across / width, 2.0))
            * smoothstep(-r * 1.5, r * 0.2, along)
            * exp(-max(along - r, 0.0) / 0.95);
    return vec3(m * uPlume, across, along);
  }

  vec2 heatBend(vec3 h) {
    float t = mod(uTime, 600.0);
    float a = noise(vec2(h.y * 9.0,        h.z * 8.0  - t * 2.4)) - 0.5;
    float b = noise(vec2(h.y * 19.0 + 5.0, h.z * 21.0 - t * 5.2)) - 0.5;
    float c = noise(vec2(h.y * 8.0 + 31.0, h.z * 11.0 - t * 3.1)) - 0.5;
    vec2 side = vec2(uWind.y, -uWind.x);
    vec2 v = side * (a * 0.044 + b * 0.017) + uWind * (c * 0.026 + b * 0.008);
    return v * h.x * vec2(uRes.y / uRes.x, 1.0);
  }

  // the metal itself stays warm, and a little of its light hangs in the air
  vec3 warm(vec3 col, vec3 h, vec2 uv) {
    vec2 d = (uv - uEngine.xy) * vec2(uRes.x / uRes.y, 1.0);
    float g = exp(-dot(d, d) / (uEngine.z * uEngine.z * 1.1)) * uPlume;
    float lum = dot(col, vec3(0.3, 0.5, 0.2));
    float beat = 0.88 + 0.12 * sin(uTime * 5.3) * sin(uTime * 2.1);
    // chrome highlights stay chrome; the shadows between the fins light up red-hot
    float deep = smoothstep(0.015, 0.16, lum) * (1.0 - smoothstep(0.30, 0.75, lum));
    col = mix(col, lum * vec3(1.55, 0.80, 0.48), g * 0.45);
    col += vec3(1.0, 0.23, 0.03) * g * g * (0.10 + deep * 0.62) * beat;
    float wisp = noise(vec2(h.y * 7.0, h.z * 5.0 - mod(uTime, 600.0) * 1.7));
    col += vec3(0.34, 0.12, 0.04) * h.x * smoothstep(0.35, 0.95, wisp) * 0.34;
    return col;
  }

  // Headline ink through the air. on: 0 hidden, 1 settled.
  vec4 ink(sampler2D words, vec2 uv, vec2 bend, float on) {
    float loose = 1.0 - on, t = mod(uTime, 600.0);
    vec4 sum = vec4(0.0);
    for (int i = 0; i < 6; i++) {
      float s = (float(i) + hash(gl_FragCoord.xy + float(i))) / 6.0;
      vec2 q = vec2(noise(uv * vec2(6.0, 7.0) - vec2(0.0, t * 1.2 + s * 0.7)) - 0.5, -0.6 * s);
      sum += texture2D(words, uv + bend + q * vec2(0.03, 0.08) * loose);
    }
    sum /= 6.0;
    vec3 c = sum.rgb / max(sum.a, 0.001);
    return vec4(mix(c, vec3(1.0, 0.50, 0.20), loose * 0.8), sum.a * smoothstep(0.0, 0.7, on));
  }
`;
