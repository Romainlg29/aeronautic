// What the three passes share: the scene, the looks and the sums.
//
// Time goes as e^(-iωt), so a path of s metres turns the phase by +ks. An amplitude is
// the root of square metres. docs/design/radar-cross-section.md has the formulas.

const TAU: f32 = 6.283185307;
const PI: f32 = 3.141592654;
// 1/√π
const SCALE: f32 = 0.5641895835;
// How far a ray starts from the surface it leaves, metres
const LIFT: f32 = 1e-4;
// A rim that is sharper, in radii times the wave number, loses as much as this one
const LEAST_ROUND: f32 = 3.0;
const STACK: u32 = 48u;

struct BvhNode {
  least: vec3f,
  first: u32,
  greatest: vec3f,
  count: u32,
}

struct Triangle {
  a: vec3f,
  // How much of a wave's amplitude its material sends back
  reflection: f32,
  ab: vec3f,
  // What it is made of, from 1. 0 is metal, or what swallows as much from any angle
  skin: u32,
  ac: vec3f,
  // How often a ray goes through. 0 when nothing does
  through: f32,
}

struct Edge {
  middle: vec3f,
  reflection: f32,
  // From one end to the other
  along: vec3f,
  // The angle outside of the wedge, over π
  outside: f32,
  // In the first face, square to the edge
  into: vec3f,
  // Those of its two faces
  skin: u32,
  // Out of the first face, away from the second
  out: vec3f,
  other_skin: u32,
}

struct View {
  // From the aircraft to the radar
  toward: vec3f,
  invocations: u32,
  // The two polarizations
  horizontal: vec3f,
  steps: u32,
  vertical: vec3f,
  looks: u32,
  // The grid of rays: a pixel's sides, and the corner of the first
  right: vec3f,
  columns: u32,
  down: vec3f,
  bounces: u32,
  corner: vec3f,
  // Which of the two separate measurements the rays are for
  half: u32,
  first: u32,
  count: u32,
  seed: u32,
  // The first look to measure and the one after the last: those of a band, or all
  first_look: u32,
  end_look: u32,
  // Wave numbers for which a ray's fields are kept: the least, and from one to the next
  least_number: f32,
  number_step: f32,
  spare: u32,
}

@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var<storage, read> nodes: array<BvhNode>;
@group(0) @binding(2) var<storage, read> triangles: array<Triangle>;
// Each a unit vector toward a radar, and that radar's wave number
@group(0) @binding(3) var<storage, read> looks: array<vec4f>;
// Of each invocation, look, half and polarization: a complex number
@group(0) @binding(4) var<storage, read_write> sums: array<vec2f>;

// Of each skin, frequency and angle, what it sends back and lets through: complex numbers for
// a field square to the plane of the wave's turn, then along it. The first entry is the layout
@group(0) @binding(6) var<storage, read> responses: array<vec4f>;

fn cis(phase: f32) -> vec2f {
  // GPUs are only sure of sines near 0
  let turned = phase - TAU * round(phase / TAU);

  return vec2f(cos(turned), sin(turned));
}

fn times(a: vec2f, b: vec2f) -> vec2f {
  return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

// sin(x) / x
fn sinc(x: f32) -> f32 {
  if abs(x) < 0.02 {
    return 1.0 - x * x / 6.0;
  }

  return cis(x).y / x;
}

fn add(invocation: u32, look: u32, half: u32, horizontal: vec2f, vertical: vec2f) {
  let at = ((invocation * view.looks + look) * 2u + half) * 2u;

  sums[at] += horizontal;
  sums[at + 1u] += vertical;
}

fn random(seed: vec3u) -> vec3f {
  var v = seed * 1664525u + 1013904223u;

  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;
  v ^= v >> vec3u(16u);
  v.x += v.y * v.z;
  v.y += v.z * v.x;
  v.z += v.x * v.y;

  return vec3f(v >> vec3u(8u)) / 16777216.0;
}

struct Hit {
  distance: f32,
  triangle: u32,
}

// Where a ray enters a box, or a negative number when it misses it
fn enter(node: u32, start: vec3f, inverse: vec3f, nearest: f32) -> f32 {
  let a = (nodes[node].least - start) * inverse;
  let b = (nodes[node].greatest - start) * inverse;
  let low = min(a, b);
  let high = max(a, b);
  let near = max(max(low.x, low.y), max(low.z, 0.0));
  let far = min(min(high.x, high.y), high.z);

  return select(-1.0, near, far >= near && near < nearest);
}

fn trace(start: vec3f, along: vec3f, is_any: bool) -> Hit {
  // A zero would make 0 × ∞
  let safe = select(along, vec3f(1e-12), abs(along) < vec3f(1e-12));
  let inverse = 1.0 / safe;
  var hit = Hit(1e30, 0xffffffffu);
  var stack: array<u32, STACK>;
  var top = 0u;
  var node = 0u;

  if enter(0u, start, inverse, hit.distance) < 0.0 {
    return hit;
  }
  loop {
    let first = nodes[node].first;
    let count = nodes[node].count;

    if count == 0u {
      let left = enter(first, start, inverse, hit.distance);
      let right = enter(first + 1u, start, inverse, hit.distance);

      if left >= 0.0 && right >= 0.0 {
        let is_left_first = left <= right;

        stack[top] = select(first, first + 1u, is_left_first);
        top += 1u;
        node = select(first + 1u, first, is_left_first);
        continue;
      }
      if left >= 0.0 || right >= 0.0 {
        node = select(first + 1u, first, left >= 0.0);
        continue;
      }
    }
    for (var at = first; at < first + count; at++) {
      let ab = triangles[at].ab;
      let ac = triangles[at].ac;
      let across = cross(along, ac);
      let determinant = dot(ab, across);

      if determinant == 0.0 {
        continue;
      }
      let scale = 1.0 / determinant;
      let to = start - triangles[at].a;
      let u = dot(to, across) * scale;
      let around = cross(to, ab);
      let v = dot(along, around) * scale;
      let distance = dot(ac, around) * scale;

      if u >= 0.0 && v >= 0.0 && u + v <= 1.0 && distance > 0.0 && distance < hit.distance {
        hit = Hit(distance, at);
        if is_any {
          return hit;
        }
      }
    }
    if top == 0u {
      break;
    }
    top -= 1u;
    node = stack[top];
  }

  return hit;
}

// Whether nothing is between a point just off a surface and the radar
fn is_seen(point: vec3f, normal: vec3f) -> bool {
  return trace(point + (normal + view.toward) * LIFT, view.toward, true).triangle == 0xffffffffu;
}

fn normal_of(triangle: u32) -> vec3f {
  return normalize(cross(triangles[triangle].ab, triangles[triangle].ac));
}
