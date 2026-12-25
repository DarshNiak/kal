/**
 * The edge of a layer, shared by the tower and the clay being pressed.
 * uLayers is 64 wide with one row per layer: red = result, green = fill, blue = layer seed.
 * M4 shows plain colours; the eight patterns arrive in M5.
 */
export const STRIPE = /* glsl */ `
uniform sampler2D uLayers;
uniform float uRows;
uniform vec3 uResults[8];
vec4 wedge(float row, float w) {
  return texture2D(uLayers, vec2((mod(w, 64.0) + 0.5) / 64.0, (row + 0.5) / uRows));
}
vec3 plain(vec4 w) {
  return uResults[int(w.r * 255.0 + 0.5)] * mix(0.86, 1.06, w.g);
}
/** angle in radians, h from 0 at the bottom of the layer to 1 at the top. */
vec3 stripe(float row, float angle, float h) {
  float w = (angle + 3.14159265) / 6.2831853 * 64.0 - 0.5;
  float s = texture2D(uLayers, vec2(0.0078, (row + 0.5) / uRows)).b * 40.0;
  w += 0.22 * sin(h * 5.0 + s + floor(w) * 2.4);
  float i = floor(w);
  // Neighbours blend over the middle 30% between their centres.
  return mix(plain(wedge(row, i)), plain(wedge(row, i + 1.0)), smoothstep(0.35, 0.65, w - i));
}
`;
