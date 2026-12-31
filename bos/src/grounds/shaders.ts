// origin: siso build
// Shared vertex shader and eight procedural fragment shaders for the living grounds.
import type { LivingGroundName } from './types.ts'

export const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`

const COMMON_GLSL = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform float u_quiet;
uniform float u_dark;
uniform vec3 u_surface;
uniform vec3 u_canvas;
uniform vec3 u_sunken;
uniform vec3 u_action;
uniform vec3 u_actionSoft;
uniform vec3 u_actionDeep;
uniform vec3 u_ink;
uniform vec3 u_muted;
uniform vec3 u_line;
uniform vec3 u_gold;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 r = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = r * p * 2.02 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float grain(vec2 px) {
  return (hash21(px) - 0.5) * 0.018;
}

vec2 aspectUv() {
  float a = max(0.01, u_res.x / max(1.0, u_res.y));
  vec2 p = v_uv - 0.5;
  p.x *= a;
  return p;
}
`

const SILK_FRAG = `${COMMON_GLSL}
float silkHeight(vec2 p, float t) {
  vec2 q = vec2(p.x * 0.92 + p.y * 0.34, p.y * 1.05 - p.x * 0.28);
  float warp = fbm(q * 0.72 + vec2(t * 0.025, -t * 0.018));
  float f1 = sin(q.y * 3.1 + q.x * 1.2 + warp * 1.65 + t * 0.12);
  float f2 = sin(q.y * 5.6 - q.x * 0.9 + f1 * 0.55 - t * 0.09);
  float f3 = cos(q.x * 2.2 + q.y * 1.8 + warp * 0.9 + t * 0.06);
  return 0.58 * f1 + 0.26 * f2 + 0.16 * f3;
}

void main() {
  vec2 p = aspectUv();
  float t = u_time;
  float e = 0.024;
  float h = silkHeight(p, t);
  float hx = silkHeight(p + vec2(e, 0.0), t);
  float hy = silkHeight(p + vec2(0.0, e), t);
  vec3 n = normalize(vec3((h - hx) / e * 0.22, (h - hy) / e * 0.22, 1.0));
  vec3 l = normalize(vec3(-0.58, 0.64, 0.50));
  vec3 view = vec3(0.0, 0.0, 1.0);
  vec3 halfV = normalize(l + view);
  float diff = clamp(dot(n, l), 0.0, 1.0);
  float sheen = pow(clamp(dot(n, halfV), 0.0, 1.0), 8.0);
  float smoothDiff = smoothstep(0.22, 0.94, diff);

  float strength = mix(1.0, 0.48, u_quiet);
  vec3 base = mix(u_surface, u_sunken, 0.25);
  vec3 trough = mix(u_surface, u_action, u_dark > 0.5 ? 0.30 : 0.22);
  vec3 mid = mix(u_surface, u_action, u_dark > 0.5 ? 0.11 : 0.07);
  vec3 crest = mix(u_surface, u_gold, u_dark > 0.5 ? 0.05 : 0.06);
  vec3 spec = mix(u_surface, u_gold, u_dark > 0.5 ? 0.10 : 0.09);

  vec3 col = mix(trough, mid, smoothDiff);
  col = mix(col, crest, smoothstep(0.60, 0.96, diff) * 0.72);
  col = mix(col, spec, sheen * (u_dark > 0.5 ? 0.28 : 0.42));

  col = mix(base, col, strength) + grain(gl_FragCoord.xy) * 0.65;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const AURORA_FRAG = `${COMMON_GLSL}
float srgbLum(vec3 c) {
  vec3 lin = pow(max(c, vec3(0.0)), vec3(2.2));
  return dot(lin, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec2 p = aspectUv();
  vec2 uv = v_uv;
  float t = u_time * 0.18;

  // Deep saturated look hue base so white text reads crisply (>= 4.5:1) everywhere.
  vec3 baseLow = u_actionDeep * 0.85;
  vec3 baseTop = mix(u_actionDeep * 1.12, u_action * 0.42, 0.45);
  vec3 col = mix(baseLow, baseTop, smoothstep(0.0, 1.0, uv.y));

  // Two sweeping polar drapery curtains with soft vertical fold striations (pure token hues).
  float w1 = fbm(vec2(p.x * 1.15 + t * 0.45, uv.y * 0.42));
  float curve1 = 0.64 + 0.15 * sin(p.x * 1.55 + t * 0.95 + w1 * 2.2);
  float dy1 = (uv.y - curve1) * (uv.y > curve1 ? 2.1 : 4.2);
  float ribbon1 = exp(-dy1 * dy1);
  float folds1 = 0.50 + 0.50 * sin(p.x * 7.2 + w1 * 5.6 - t * 0.8);
  float band1 = ribbon1 * folds1 * smoothstep(0.08, 0.42, uv.y);

  float w2 = fbm(vec2(p.x * 1.5 - t * 0.34 + 3.7, uv.y * 0.52));
  float curve2 = 0.38 + 0.13 * cos(p.x * 1.25 - t * 0.7 + w2 * 1.9);
  float dy2 = (uv.y - curve2) * (uv.y > curve2 ? 2.4 : 4.6);
  float ribbon2 = exp(-dy2 * dy2);
  float folds2 = 0.48 + 0.52 * sin(p.x * 5.4 - w2 * 4.8 + t * 0.65);
  float band2 = ribbon2 * folds2 * smoothstep(0.02, 0.34, uv.y);

  float dyH = (uv.y - 0.10) * 2.8;
  float horizon = exp(-dyH * dyH) * (0.55 + 0.45 * smoothstep(-0.9, 0.8, p.x));

  float s = mix(1.0, 0.52, u_quiet);
  vec3 curtainA = mix(u_action * 0.95, u_actionSoft, 0.35);
  vec3 curtainB = mix(u_action * 0.72, u_gold * 0.82, 0.52);
  col += curtainA * band1 * 0.52 * s;
  col += curtainB * band2 * 0.40 * s;
  col += u_gold * horizon * 0.22 * s;

  // Compress TRUE linear luminance to <= 0.175 so white text always clears 4.5:1 (1.05 / 0.225 = 4.67:1).
  float lum = srgbLum(col);
  if (lum > 0.175) col *= pow(0.175 / lum, 1.0 / 2.2);

  float vig = 1.0 - 0.14 * dot(uv - 0.5, uv - 0.5) * 1.6;
  col = col * vig + grain(gl_FragCoord.xy) * 0.7;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const INK_WATER_FRAG = `${COMMON_GLSL}
void main() {
  vec2 p = aspectUv();
  float t = u_time * 0.08;

  // Double domain warp mimics sumi-e ink blooming gently through cotton paper.
  vec2 q = vec2(fbm(p * 1.5 + vec2(0.0, t)), fbm(p * 1.5 + vec2(5.2, 1.3 - t * 0.7)));
  vec2 r = vec2(fbm(p * 1.8 + 2.6 * q + vec2(1.7, 9.2) + t * 0.5), fbm(p * 1.8 + 2.6 * q + vec2(8.3, 2.8) - t * 0.4));
  float f = fbm(p * 1.65 + 2.0 * r);

  float d1 = length(p - vec2(-0.52, 0.16));
  float d2 = length(p - vec2(0.58, -0.18));
  float b1 = smoothstep(0.92, 0.10, d1 + (f - 0.5) * 0.62);
  float b2 = smoothstep(0.84, 0.12, d2 + (r.x - 0.5) * 0.54);
  float bloom = clamp(max(b1, b2 * 0.76), 0.0, 1.0);

  // Crisp meniscus rings where diluted pigment settles at wet paper edges.
  float r1d = (bloom - 0.28) * 18.0;
  float r2d = (bloom - 0.62) * 15.0;
  float ring1 = exp(-r1d * r1d);
  float ring2 = exp(-r2d * r2d);

  float s = mix(1.0, 0.46, u_quiet);
  vec3 paper = mix(u_surface, u_canvas, 0.20);
  vec3 washA = mix(u_surface, u_action, u_dark > 0.5 ? 0.26 : 0.16);
  vec3 washB = mix(u_surface, u_action, u_dark > 0.5 ? 0.40 : 0.28);
  vec3 edgeCol = mix(u_surface, u_action, u_dark > 0.5 ? 0.48 : 0.34);

  vec3 col = mix(paper, washA, bloom * 0.88 * s);
  col = mix(col, washB, smoothstep(0.50, 0.96, bloom) * 0.72 * s);
  col = mix(col, edgeCol, (ring1 * 0.36 + ring2 * 0.24) * s);

  float tooth = (vnoise(gl_FragCoord.xy * 0.32) - 0.5) * 0.014;
  col += tooth + grain(gl_FragCoord.xy) * 0.7;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const DAWN_HILLS_FRAG = `${COMMON_GLSL}
float ridge(float x, float freq, float phase, float amp, float y0, float t) {
  float n = sin(x * freq + phase + t) * 0.6 + sin(x * freq * 2.13 - phase * 0.7) * 0.28 + sin(x * freq * 4.1 + 1.2) * 0.12;
  return y0 + n * amp;
}

void main() {
  vec2 uv = v_uv;
  vec2 p = aspectUv();
  float t = u_time * 0.08;
  float s = mix(1.0, 0.5, u_quiet);

  // Soft dawn sky with delicate warm glow from top-left horizon.
  vec3 skyTop = mix(u_surface, u_action, u_dark > 0.5 ? 0.16 : 0.06);
  vec3 skyLow = mix(u_surface, u_gold, u_dark > 0.5 ? 0.09 : 0.16);
  vec3 col = mix(skyLow, skyTop, smoothstep(0.18, 0.98, uv.y));

  // Subtle low sun disc behind mist.
  float sunD = length((uv - vec2(0.72, 0.56)) * vec2(u_res.x / max(1.0, u_res.y), 1.0));
  float sunDisc = smoothstep(0.13, 0.118, sunD);
  float sunHalo = exp(-sunD * 3.8) * 0.16 * s;
  col = mix(col, mix(u_surface, u_gold, u_dark > 0.5 ? 0.22 : 0.32), sunHalo + sunDisc * 0.55 * s);

  // Four atmospheric ridge layers, softly tinted from look hue while keeping ink readable.
  float r1 = ridge(p.x, 1.55, 0.4, 0.075, 0.46, t * 0.25);
  float r2 = ridge(p.x, 1.95, 2.1, 0.068, 0.36, -t * 0.18);
  float r3 = ridge(p.x, 2.40, 4.0, 0.058, 0.24, t * 0.14);
  float r4 = ridge(p.x, 1.75, 5.2, 0.048, 0.13, -t * 0.10);

  vec3 mist = mix(u_surface, u_canvas, 0.4);
  vec3 c1 = mix(u_surface, u_action, (u_dark > 0.5 ? 0.18 : 0.10) * s);
  vec3 c2 = mix(u_surface, u_action, (u_dark > 0.5 ? 0.24 : 0.15) * s);
  vec3 c3 = mix(u_surface, u_action, (u_dark > 0.5 ? 0.30 : 0.20) * s);
  vec3 c4 = mix(u_surface, u_action, (u_dark > 0.5 ? 0.36 : 0.25) * s);

  float aa = 1.6 / max(120.0, u_res.y);
  // Subtle mist wash hugging base of each ridge.
  float m1 = smoothstep(r1, r1 - 0.10, uv.y);
  col = mix(col, mix(c1, mist, smoothstep(0.0, 0.14, r1 - uv.y) * 0.38), m1);
  col = mix(col, mix(c2, mist, smoothstep(0.0, 0.12, r2 - uv.y) * 0.34), smoothstep(r2 + aa, r2 - aa, uv.y));
  col = mix(col, mix(c3, mist, smoothstep(0.0, 0.10, r3 - uv.y) * 0.28), smoothstep(r3 + aa, r3 - aa, uv.y));
  col = mix(col, c4, smoothstep(r4 + aa, r4 - aa, uv.y));

  // Crisp lit rim on the front two ridges.
  float rim2 = exp(-abs(uv.y - r2) * 210.0) * 0.25 * s;
  float rim3 = exp(-abs(uv.y - r3) * 210.0) * 0.28 * s;
  col = mix(col, mix(u_surface, u_gold, 0.18), rim2 + rim3);

  col += grain(gl_FragCoord.xy);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const CONTOURS_FRAG = `${COMMON_GLSL}
float elev(vec2 p, float t) {
  float e = fbm(p * 1.45 + vec2(t * 0.04, -t * 0.025));
  e += 0.28 * exp(-dot(p - vec2(-0.42, 0.12), p - vec2(-0.42, 0.12)) * 3.8);
  e += 0.24 * exp(-dot(p - vec2(0.46, -0.16), p - vec2(0.46, -0.16)) * 4.4);
  e += 0.06 * sin(p.x * 2.2 + t * 0.12) * cos(p.y * 2.0 - t * 0.1);
  return e;
}

void main() {
  vec2 p = aspectUv();
  float t = u_time;
  float e = elev(p, t);
  float px = 2.0 / max(180.0, min(u_res.x, u_res.y));
  float ex = elev(p + vec2(px, 0.0), t);
  float ey = elev(p + vec2(0.0, px), t);
  float grad = max(0.0005, length(vec2(ex - e, ey - e)));

  float levels = 11.0;
  float v = e * levels;
  float dist = abs(fract(v - 0.5) - 0.5) / (grad * levels);
  float minor = 1.0 - smoothstep(0.65, 1.55, dist);

  float vMajor = e * (levels * 0.25);
  float distMajor = abs(fract(vMajor - 0.5) - 0.5) / (grad * levels * 0.25);
  float major = 1.0 - smoothstep(0.85, 1.85, distMajor);

  float s = mix(1.0, 0.45, u_quiet);
  // Subtle elevation tint bands for tactile printed-map depth.
  float terrace = floor(e * 4.0) / 4.0;
  vec3 base = mix(u_surface, u_sunken, 0.28 + terrace * 0.35 * s);
  vec3 minorCol = mix(u_surface, u_line, u_dark > 0.5 ? 0.65 : 0.72);
  vec3 majorCol = mix(u_surface, u_action, u_dark > 0.5 ? 0.58 : 0.45);

  vec3 col = base;
  col = mix(col, minorCol, minor * 0.72 * s);
  col = mix(col, majorCol, major * 0.68 * s);
  col += grain(gl_FragCoord.xy) * 0.7;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const WINDOW_LIGHT_FRAG = `${COMMON_GLSL}
void main() {
  vec2 uv = v_uv;
  float t = u_time * 0.10;
  float s = mix(1.0, 0.48, u_quiet);

  // Perspective skew mimicking morning sunlight cast through a tall casement window.
  vec2 w = vec2(
    uv.x + (uv.y - 0.5) * 0.46 - 0.12 + sin(t * 0.55) * 0.025,
    uv.y * 1.15 - 0.06 + cos(t * 0.42) * 0.018
  );

  // Window outer frame with crisp architectural penumbra.
  float inX = smoothstep(0.14, 0.18, w.x) * (1.0 - smoothstep(0.78, 0.83, w.x));
  float inY = smoothstep(0.05, 0.11, w.y) * (1.0 - smoothstep(0.90, 0.95, w.y));
  float pane = inX * inY;

  // Timber mullions (one vertical, two horizontal).
  float vBar = 1.0 - (smoothstep(0.45, 0.465, w.x) * (1.0 - smoothstep(0.485, 0.50, w.x)));
  float hBar1 = 1.0 - (smoothstep(0.34, 0.358, w.y) * (1.0 - smoothstep(0.378, 0.396, w.y)));
  float hBar2 = 1.0 - (smoothstep(0.64, 0.658, w.y) * (1.0 - smoothstep(0.678, 0.696, w.y)));
  float bars = vBar * hBar1 * hBar2;

  // Subtle shifting botanical leaf shadow across sunlit panes.
  vec2 lp = vec2(w.x * 5.8 + sin(t * 0.85 + w.y * 3.0) * 0.16, w.y * 5.4 + cos(t * 0.65) * 0.12);
  float leaves = smoothstep(0.42, 0.68, fbm(lp));
  float dapple = mix(1.0, 0.52, leaves * 0.72);

  float light = pane * bars * dapple;
  float falloff = smoothstep(1.0, 0.14, uv.x) * 0.38 + 0.62;

  vec3 wallShade = mix(u_surface, u_action, u_dark > 0.5 ? 0.19 : 0.12);
  vec3 wallBase = mix(u_surface, u_sunken, 0.55);
  vec3 base = mix(wallBase, wallShade, 0.58);
  vec3 sunlit = mix(u_surface, u_gold, u_dark > 0.5 ? 0.18 : 0.24);

  vec3 col = mix(base, sunlit, light * falloff * 0.94 * s);
  float plaster = (fbm(uv * vec2(16.0, 11.0)) - 0.5) * 0.020;
  col += plaster + grain(gl_FragCoord.xy) * 0.7;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const DOT_FIELD_FRAG = `${COMMON_GLSL}
void main() {
  vec2 res = max(vec2(1.0), u_res);
  float stepPx = res.x < 320.0 ? 15.0 : 21.0;
  vec2 cell = gl_FragCoord.xy / stepPx;
  vec2 id = floor(cell);
  vec2 local = fract(cell) - 0.5;

  vec2 center = (id + 0.5) * stepPx / res;
  float asp = res.x / res.y;
  vec2 rel = (center - vec2(0.56, 0.46)) * vec2(asp, 1.0);
  float d = length(rel);

  float t = u_time * 0.85;
  float w1 = sin(d * 7.4 - t) * 0.5 + 0.5;
  float w2 = sin((rel.x * 2.2 - rel.y * 1.4) + t * 0.55) * 0.5 + 0.5;
  float wave = mix(w1, w2, 0.34);

  // Subtle falloff at far corners so the field rests comfortably inside its frame.
  float edge = 1.0 - smoothstep(0.42, 1.15, d);
  float r = mix(0.065, 0.215, wave) * mix(0.75, 1.0, edge);
  float dist = length(local);
  float aa = 1.15 / stepPx;
  float dotMask = 1.0 - smoothstep(r - aa, r + aa, dist);

  float s = mix(1.0, 0.48, u_quiet);
  vec3 base = mix(u_surface, u_canvas, 0.24);
  vec3 calmDot = mix(u_surface, u_line, u_dark > 0.5 ? 0.72 : 0.85);
  vec3 crestDot = mix(u_surface, u_action, u_dark > 0.5 ? 0.52 : 0.44);
  vec3 dotCol = mix(calmDot, crestDot, smoothstep(0.48, 0.92, wave));

  vec3 col = mix(base, dotCol, dotMask * 0.82 * s);
  col += grain(gl_FragCoord.xy) * 0.6;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

const SAND_RIPPLES_FRAG = `${COMMON_GLSL}
float sandH(vec2 p, float t) {
  vec2 q = vec2(p.x * 0.78 + p.y * 0.24, p.y * 0.98 - p.x * 0.20);
  float warp = fbm(q * 1.15 + vec2(t * 0.02, 0.0)) * 1.1;
  float r1 = sin(q.y * 13.5 + warp * 2.8 - t * 0.14);
  float ridge = r1 * 0.5 + 0.5;
  float dune = pow(max(0.0, ridge), 1.35);
  float micro = (fbm(q * 5.2 + vec2(warp)) - 0.5) * 0.10;
  return dune * 0.86 + micro;
}

void main() {
  vec2 p = aspectUv();
  float t = u_time;
  float e = 0.018;
  float h = sandH(p, t);
  float hx = sandH(p + vec2(e, 0.0), t);
  float hy = sandH(p + vec2(0.0, e), t);
  vec3 n = normalize(vec3((h - hx) / e * 0.095, (h - hy) / e * 0.095, 1.0));
  vec3 l = normalize(vec3(-0.62, 0.60, 0.50));
  float diff = clamp(dot(n, l), 0.0, 1.0);

  float s = mix(1.0, 0.45, u_quiet);
  // Harmonious single-family limestone / warm sand tones (no harsh blue-tan stripes).
  vec3 base = mix(u_surface, u_gold, u_dark > 0.5 ? 0.05 : 0.09);
  vec3 trough = mix(u_sunken, u_gold, u_dark > 0.5 ? 0.03 : 0.06);
  trough = mix(trough, u_action, u_dark > 0.5 ? 0.12 : 0.07);
  vec3 crest = mix(u_surface, u_gold, u_dark > 0.5 ? 0.11 : 0.15);

  vec3 col = mix(trough, base, smoothstep(0.16, 0.62, diff));
  col = mix(col, crest, smoothstep(0.64, 0.98, diff) * 0.68);
  col = mix(base, col, s);

  float speckle = (hash21(floor(gl_FragCoord.xy * 0.8)) - 0.5) * 0.016;
  col += speckle + grain(gl_FragCoord.xy) * 0.6;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`

export const SHADER_SOURCES: Readonly<Record<Exclude<LivingGroundName, 'caldera' | 'dusk-tide'>, string>> = {
  silk: SILK_FRAG,
  aurora: AURORA_FRAG,
  'ink-water': INK_WATER_FRAG,
  'dawn-hills': DAWN_HILLS_FRAG,
  contours: CONTOURS_FRAG,
  'window-light': WINDOW_LIGHT_FRAG,
  'dot-field': DOT_FIELD_FRAG,
  'sand-ripples': SAND_RIPPLES_FRAG,
}
