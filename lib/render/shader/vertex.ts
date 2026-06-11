/**
 * Vertex stage for the full-screen pass. A single triangle generated from
 * gl_VertexID covers the viewport with no vertex buffers at all, which is the
 * leanest way to feed a fragment-shader ray tracer in WebGL2.
 */
export const VERTEX_SOURCE = `#version 300 es
void main() {
  // Vertex ids 0, 1, 2 map to (-1,-1), (3,-1), (-1,3): one triangle whose
  // clipped interior is exactly the full screen.
  vec2 corner = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}
`;
