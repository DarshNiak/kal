/**
 * The edge of a layer, shared by the tower and the clay being pressed, so a stripe
 * looks the same before and after it joins the tower.
 * uLayers is 64 wide with one row per layer: red = result, green = fill, blue = layer seed.
 *
 * Pattern space: x runs once round the tower in AROUND units (close to 1 m each) and
 * every noise repeats after that, so there is no seam. y is metres up the layer, 0 to 2.
 */
export const LAYER_DATA = /* glsl */ `
#define AROUND 96.0
uniform highp sampler2D uLayers;
uniform float uRows;
vec4 wedge(float row, float w) {
  return texelFetch(uLayers, ivec2(int(mod(w, 64.0)), int(mod(row, uRows))), 0);
}
float hashP(vec2 i, float period) {
  i.x = mod(i.x, period);
  vec2 p = fract(i * vec2(0.12334, 0.34545) + 0.137);
  p += dot(p, p.yx + 34.345);
  return fract((p.x + p.y) * p.x * 7.13);
}
/** Smooth noise with f.x × AROUND cells round the tower. */
float noiseP(vec2 p, vec2 f) {
  p *= f;
  float period = AROUND * f.x;
  vec2 i = floor(p), u = fract(p);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(hashP(i, period), hashP(i + vec2(1, 0), period), u.x),
             mix(hashP(i + vec2(0, 1), period), hashP(i + vec2(1, 1), period), u.x), u.y);
}
/** How far the surface bulges in or out, -1 to 1, fading to nothing at the lips. */
float lump(float row, float angle, float h) {
  float s = wedge(row, 0.0).b * 255.0;
  vec2 p = vec2((angle / 6.2831853 + 0.5) * AROUND, h * 2.0 + s * 5.0);
  return (noiseP(p, vec2(0.5, 0.8)) * 2.0 - 1.0) * sin(3.14159 * clamp(h, 0.0, 1.0));
}
`;

export const STRIPE = /* glsl */ `
uniform vec3 uResults[8];
uniform vec3 uAgate[3];

struct Look {
  vec3 c;
  float gloss;  // 0 matt clay, 1 polished
  float light;  // light from inside, added to the glow
  float relief; // m, for the surface normal
};

/** Nearest and second nearest scattered point, and a random value for the nearest. */
vec3 cellsP(vec2 p, vec2 f) {
  p *= f;
  float period = AROUND * f.x;
  vec2 i = floor(p), u = fract(p);
  float a = 9.0, b = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    float n = hashP(i + g, period);
    float d = length(g + 0.15 + 0.7 * vec2(n, fract(n * 57.3)) - u);
    if (d < a) { b = a; a = d; id = fract(n * 91.7); }
    else if (d < b) b = d;
  }
  return vec3(a, b, id);
}

Look clayLook(vec3 base, vec2 p) {
  vec2 g = p * 6.0, cell = floor(g);
  float n = hashP(cell, AROUND * 6.0);
  float dot_ = length(fract(g) - 0.3 - 0.4 * vec2(fract(n * 31.0), fract(n * 73.0)));
  float speck = step(0.86, n) * smoothstep(0.26, 0.1, dot_);
  vec3 c = base * (0.95 + 0.09 * noiseP(p, vec2(1.0, 2.0)));
  c *= 1.0 - 0.16 * speck;
  return Look(c, 0.0, 0.0, 0.0);
}

// Clear streaks leaning through pale gold, with a bright rim.
Look glassLook(vec3 base, vec2 p, float h, float facing) {
  float lean = noiseP(p + vec2(p.y * 0.9, 0.0), vec2(3.0, 0.35));
  float fine = noiseP(p + vec2(p.y * 0.9, 7.0), vec2(8.0, 0.3));
  float streak = smoothstep(0.56, 0.8, lean) + 0.5 * smoothstep(0.66, 0.9, fine);
  float dark = smoothstep(0.42, 0.2, lean);
  vec3 c = mix(base, vec3(1.0, 0.98, 0.9), min(1.0, streak) * 0.85);
  c = mix(c, base * vec3(0.86, 0.7, 0.42), dark * 0.6);
  float rim = smoothstep(0.80, 0.93, h) * smoothstep(1.0, 0.95, h) + 0.6 * smoothstep(0.2, 0.09, h) * smoothstep(0.0, 0.05, h);
  c = mix(c, vec3(1.0, 0.97, 0.84), rim * 0.9);
  return Look(c, 1.0, 0.12 * streak + 0.35 * rim + 0.25 * pow(1.0 - facing, 3.0), 0.0);
}

// Flat facets that meet in sharp pale ridges.
Look crystalLook(vec3 base, vec2 p) {
  vec2 q = p + vec2(p.y * 0.5, 0.0);
  vec3 v = cellsP(q, vec2(1.5, 1.0));
  vec3 w = cellsP(q + vec2(0.0, 31.0), vec2(4.0, 2.4));
  float ridge = smoothstep(0.09, 0.0, v.y - v.x);
  float tilt = fract(v.z * 7.7) - 0.5;
  float face = mix(0.56, 1.22, v.z) + 0.5 * tilt * (v.x - 0.3);
  vec3 c = base * face * (0.9 + 0.2 * step(0.5, w.z));
  c = mix(c, base * vec3(0.55, 0.72, 0.95), smoothstep(0.45, 0.0, v.z) * 0.6);
  c = mix(c, vec3(0.95, 1.0, 1.0), ridge * 0.85);
  return Look(c, 1.0, 0.25 * ridge + 0.12 * step(0.86, v.z), (v.y - v.x) * 0.05);
}

// Pressed fronds: a bent stem with leaflets that get shorter towards the tip.
Look fernLook(vec3 base, vec2 p, float h, float s) {
  float ink = 0.0;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    vec2 q = vec2(p.x / 1.5 + fk * 0.5, h);
    float id = floor(q.x);
    float n = hashP(vec2(id, s + fk * 17.0), 64.0);
    float up = n > 0.45 ? h : 1.0 - h; // some hang down
    float y = clamp((up - 0.03) / (0.74 + 0.22 * n), 0.0, 1.0);
    float bend = (fract(n * 13.0) - 0.5) * 0.5 * y * y;
    float x = (fract(q.x) - 0.5 - bend) * 1.5;
    float d = abs(x);
    float width = 0.52 * (1.0 - y) * smoothstep(0.0, 0.16, y);
    float leaflet = abs(fract((y * 2.0 - d * 0.75) * 4.5) - 0.5) * 2.0;
    float leaf = smoothstep(width, width - 0.07, d) * smoothstep(0.78, 0.5, leaflet + d / max(width, 0.01) * 0.25);
    float stem = smoothstep(0.045, 0.02, d) * step(y, 0.98);
    float inside = step(0.001, y) * step(y, 0.995);
    ink = max(ink, max(leaf, stem) * inside * (k == 0 ? 1.0 : 0.55));
  }
  vec3 c = base * (0.92 + 0.3 * noiseP(p, vec2(1.0, 1.5)));
  c = mix(c, base * vec3(0.24, 0.36, 0.30), ink);
  return Look(c, 0.1, 0.0, -0.02 * ink);
}

// Bands that flow like poured paint.
Look agateLook(vec2 p) {
  float warp = noiseP(p, vec2(0.25, 0.5)) * 2.6 + noiseP(p + vec2(0.0, 5.0), vec2(1.0, 1.0)) * 0.8;
  float t = p.y * 1.35 + warp * 1.5;
  float f = fract(t * 0.75) * 3.0;
  float i = floor(f);
  float e = smoothstep(0.72, 0.95, fract(f));
  vec3 a = i < 0.5 ? uAgate[0] : i < 1.5 ? uAgate[1] : uAgate[2];
  vec3 b = i < 0.5 ? uAgate[1] : i < 1.5 ? uAgate[2] : uAgate[0];
  vec3 c = mix(a, b, e);
  float line = abs(fract(t * 3.0) - 0.5) * 2.0;
  c *= 0.9 + 0.16 * smoothstep(0.1, 0.5, line);
  return Look(c, 0.7, 0.05, 0.0);
}

// Honey, lit from inside, with small dark things caught in it.
Look amberLook(vec3 base, vec2 p, float h) {
  float cloud = noiseP(p, vec2(0.5, 0.9)) * 0.65 + noiseP(p + vec2(0.0, 9.0), vec2(2.0, 2.0)) * 0.35;
  float heart = sin(3.14159 * h) * smoothstep(0.25, 0.75, cloud);
  vec3 c = mix(base * vec3(0.72, 0.5, 0.3), base * vec3(1.12, 1.18, 1.3), heart);
  vec3 v = cellsP(p, vec2(2.0, 2.0));
  float speck = smoothstep(0.24, 0.13, v.x + 0.1 * v.z) * step(0.45, v.z);
  c = mix(c, vec3(0.16, 0.06, 0.02), speck * 0.9);
  float bubble = smoothstep(0.05, 0.0, abs(v.x - 0.2)) * step(v.z, 0.16);
  c = mix(c, vec3(1.0, 0.88, 0.55), bubble * 0.7);
  return Look(c, 0.9, 0.4 * heart * (1.0 - speck), 0.0);
}

// Cloudy green with thin pale veins.
Look jadeLook(vec3 base, vec2 p) {
  vec2 q = p + vec2(noiseP(p, vec2(0.5, 1.0)) * 1.6, noiseP(p + vec2(0.0, 3.0), vec2(0.5, 0.8)) * 1.6);
  float a = abs(noiseP(q, vec2(1.0, 1.1)) - 0.5);
  float b = abs(noiseP(q + vec2(0.0, 13.0), vec2(2.0, 2.0)) - 0.5);
  float vein = smoothstep(0.055, 0.0, a) + 0.5 * smoothstep(0.045, 0.0, b);
  vec3 c = base * (0.62 + 0.7 * noiseP(p + vec2(0.0, 21.0), vec2(0.5, 1.0)));
  c = mix(c, vec3(0.80, 0.95, 0.86), min(1.0, vein) * 0.8);
  return Look(c, 0.75, 0.05 + 0.1 * vein, 0.0);
}

// Milk with patches of colour that change as the tower turns or the camera moves.
Look opalLook(vec3 base, vec2 p, float facing, float side) {
  vec3 v = cellsP(p + vec2(noiseP(p, vec2(1.0, 1.0)), 0.0), vec2(1.5, 1.6));
  float phase = v.z * 1.3 + side * 1.6 + facing * 1.2 + v.x * 0.25;
  vec3 fire = 0.5 + 0.5 * cos(6.2831853 * (phase + vec3(0.0, 0.33, 0.67)));
  float flash = smoothstep(0.6, 0.1, v.x);
  fire = mix(vec3(dot(fire, vec3(0.34))), fire, 0.75);
  vec3 c = mix(base, fire * 1.1, 0.1 + 0.42 * flash);
  c = mix(c, base * 1.05, 0.35 * noiseP(p, vec2(2.0, 2.0)));
  return Look(c, 1.0, 0.1 + 0.15 * flash, 0.0);
}

Look lookOf(float result, float fill, vec2 p, float h, float s, float facing, float side) {
  int r = int(result * 255.0 + 0.5);
  vec3 base = uResults[r];
  Look k;
  if (r == 0) return clayLook(base, p);
  else if (r == 1) k = glassLook(base, p, h, facing);
  else if (r == 2) k = crystalLook(base, p);
  else if (r == 3) k = fernLook(base, p, h, s);
  else if (r == 4) k = agateLook(p);
  else if (r == 5) k = amberLook(base, p, h);
  else if (r == 6) k = jadeLook(base, p);
  else k = opalLook(base, p, facing, side);
  // More material: richer and brighter.
  k.c = mix(base, k.c, 0.5 + 0.5 * fill) * mix(0.86, 1.06, fill);
  k.light *= fill;
  return k;
}

/** angle in radians, h from 0 at the bottom of the layer to 1 at the top. */
Look stripe(float row, float angle, float h, float facing, float side) {
  float turn = angle / 6.2831853 + 0.5;
  float s = floor(wedge(row, 0.0).b * 255.0 + 0.5);
  vec2 p = vec2(turn * AROUND, h * 2.0 + s * 5.0);
  float w = turn * 64.0 - 0.5;
  w += 0.2 * sin(h * 5.0 + s + floor(w) * 2.4) + 0.12 * sin(h * 13.0 + s * 1.7);
  float i = floor(w);
  // Neighbours blend over the middle 30% between their centres.
  float t = smoothstep(0.35, 0.65, w - i);
  vec4 a = wedge(row, i), b = wedge(row, i + 1.0);
  if (a.r == b.r) return lookOf(a.r, mix(a.g, b.g, w - i), p, h, s, facing, side);
  if (t <= 0.0) return lookOf(a.r, a.g, p, h, s, facing, side);
  if (t >= 1.0) return lookOf(b.r, b.g, p, h, s, facing, side);
  Look x = lookOf(a.r, a.g, p, h, s, facing, side);
  Look y = lookOf(b.r, b.g, p, h, s, facing, side);
  return Look(mix(x.c, y.c, t), mix(x.gloss, y.gloss, t), mix(x.light, y.light, t), mix(x.relief, y.relief, t));
}
`;

/** Tilt the normal by the slope of `relief`, in metres. */
export const RELIEF = /* glsl */ `
vec3 rdx = dFdx(-vViewPosition), rdy = dFdy(-vViewPosition);
vec3 r1 = cross(rdy, normal), r2 = cross(normal, rdx);
float rdet = dot(rdx, r1);
vec3 rgrad = sign(rdet) * (dFdx(relief) * r1 + dFdy(relief) * r2) / max(abs(rdet), 1e-6);
normal = normalize(normal - rgrad * min(1.0, 0.6 / max(length(rgrad), 1e-4)));
`;

/** Soft light spilling out from the edge while it is hot: a ring of additive sprites. */
export const BLOOM_VERTEX = /* glsl */ `
${LAYER_DATA}
attribute float aAngle;
uniform vec3 uResults[8];
uniform float uCount, uReveal, uFront, uSweep, uRadius, uSize;
varying vec2 vQuad;
varying vec3 vTint;
void main() {
  float away = abs(mod(aAngle - uFront + 9.42477796, 6.2831853) - 3.14159265) / 3.14159265;
  float lit = (uReveal - away * uSweep) / (1.0 - uSweep);
  float level = smoothstep(0.0, 0.08, lit) * (1.0 - smoothstep(0.1, 1.0, lit));
  vec4 w = wedge(uCount, floor((aAngle / 6.2831853 + 0.5) * 64.0));
  vTint = mix(vec3(1.0, 0.82, 0.52), uResults[int(w.r * 255.0 + 0.5)], smoothstep(0.05, 0.5, lit)) * level;
  vQuad = position.xy;
  vec4 at = modelViewMatrix * vec4(cos(aAngle) * uRadius, 0.0, sin(aAngle) * uRadius, 1.0);
  at.xy += position.xy * uSize * step(0.001, level);
  gl_Position = projectionMatrix * at;
}
`;
export const BLOOM_FRAGMENT = /* glsl */ `
varying vec2 vQuad;
varying vec3 vTint;
uniform float uLevel;
void main() {
  float a = max(0.0, 1.0 - length(vQuad));
  gl_FragColor = vec4(vTint * a * a * uLevel, 1.0);
}
`;
