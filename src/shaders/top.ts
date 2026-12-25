/**
 * The top surface and the water share two small textures made from the grid:
 *   heights: solid height, water height, water depth, corner shade
 *   slopes:  solid normal x/z, water normal x/z
 * and one for colour: sand, seed, plant and wetness shares.
 */
export const TOP_VERTEX_PARS = /* glsl */ `
uniform sampler2D uHeights;
uniform sampler2D uSlopes;
uniform float uSpan;
varying vec2 vPlane;
vec2 gridUv(vec2 p) { return p / uSpan + 0.5; }
`;

export const SOLID_NORMAL = /* glsl */ `
vec2 slope = textureLod(uSlopes, gridUv(position.xz), 0.0).xy;
vec3 objectNormal = normalize(vec3(slope.x, 1.0, slope.y));
`;

export const SOLID_POSITION = /* glsl */ `
vec3 transformed = position;
transformed.y = textureLod(uHeights, gridUv(position.xz), 0.0).x;
vPlane = position.xz;
`;

export const WATER_NORMAL = SOLID_NORMAL.replace('.xy;', '.zw;');
export const WATER_POSITION = SOLID_POSITION.replace('.x;\nvPlane', '.y;\nvPlane');

export const TOP_FRAGMENT_PARS = /* glsl */ `
uniform sampler2D uHeights;
uniform sampler2D uMix;
uniform float uSpan;
uniform float uTime;
uniform float uOcclusion;
uniform vec3 uClay, uSand, uSeed, uPlant, uWater;
varying vec2 vPlane;
`;

export const SOLID_COLOUR = /* glsl */ `
vec2 guv = vPlane / uSpan + 0.5;
vec4 mixes = texture2D(uMix, guv);
float shade = texture2D(uHeights, guv).a;
float grain = hash21(floor(vPlane * 9.0));
float soft = vnoise(vPlane * 0.7);

vec3 clay = uClay * (0.97 + 0.05 * soft);
clay *= 1.0 - 0.07 * smoothstep(0.93, 0.99, grain);

float ripple = sin(vPlane.x * 2.6 + vPlane.y * 1.3 + 3.0 * vnoise(vPlane * 0.45));
vec3 sand = uSand * (0.96 + 0.045 * ripple + 0.07 * (grain - 0.5));

vec2 pip = pebbles(vPlane * 2.1);
vec3 seedTint = mix(uSeed * 0.85, uSeed * 1.35, pip.y);
vec3 seed = mix(seedTint, uSeed * 0.55, smoothstep(0.28, 0.52, pip.x));

vec3 leaf = uPlant * (0.82 + 0.3 * vnoise(vPlane * 2.4));

// Push the shares apart a little so materials meet along a soft paper edge.
vec3 m = mixes.rgb + (vnoise(vPlane * 1.6) - 0.5) * 0.25 * step(0.02, mixes.rgb);
m = smoothstep(0.25, 0.75, m);
vec3 c = mix(clay, sand, m.r);
c = mix(c, seed, m.g);
c = mix(c, leaf, m.b);
c *= mix(vec3(1.0), vec3(0.80, 0.84, 0.86), mixes.a);
c *= 1.0 - uOcclusion * shade;
diffuseColor.rgb = c;
`;

export const WATER_COLOUR = /* glsl */ `
vec2 guv = vPlane / uSpan + 0.5;
float depth = texture2D(uHeights, guv).b;
float edge = smoothstep(0.02, 0.16, depth);
if (edge < 0.02) discard;
vec2 flow = vPlane * 0.55;
float a = vnoise(flow + vec2(uTime * 0.35, uTime * 0.12));
float b = vnoise(flow * 1.7 - vec2(uTime * 0.22, -uTime * 0.3) + 9.0);
float glint = smoothstep(0.07, 0.0, abs(a - b)) * smoothstep(0.45, 0.8, vnoise(flow * 0.6 + uTime * 0.1)) * 0.3;
vec3 w = mix(uWater * 1.12, uWater * 0.72, smoothstep(0.1, 1.6, depth));
w += glint;
w = mix(vec3(1.0), w, smoothstep(0.02, 0.34, depth) * 0.75 + 0.25); // pale rim at the shore
diffuseColor.rgb = w;
diffuseColor.a = edge * mix(0.62, 0.9, smoothstep(0.0, 1.4, depth));
`;
