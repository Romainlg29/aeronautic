// Waves that cling to a smooth skin past the horizon, creep round behind it and leave
// toward the radar on the other side.

struct Normals {
  corners: array<vec4f, 3>,
}

@group(0) @binding(5) var<storage, read> normals: array<Normals>;

const MOST_STEPS: u32 = 96u;
// Past this it is 40 dB down
const MOST_DEPTH: f32 = 5.2;

struct Walk {
  point: vec3f,
  normal: vec3f,
  along: vec3f,
  // Metres on the skin
  path: f32,
  // How deep in the shadow, but for the wave number's cube root
  depth: f32,
  // Radians a metre where it ends
  bend: f32,
  // How wide a strip of the wave is, to what it was. Below 0 once its rays have crossed
  spread: f32,
  is_through: bool,
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  for (var step = 0u; step < view.steps; step++) {
    let at = view.first + id.x + step * view.invocations;

    if at >= view.count {
      return;
    }
    launch(id.x, at);
  }
}

// Whether the horizon crosses a triangle, and what goes over it there.
fn launch(invocation: u32, at: u32) {
  let corners = normals[at].corners;
  let facing = vec3f(
    dot(corners[0].xyz, view.toward),
    dot(corners[1].xyz, view.toward),
    dot(corners[2].xyz, view.toward),
  );
  let is_lit = facing > vec3f(0.0);

  if all(is_lit) || !any(is_lit) {
    return;
  }
  let triangle = triangles[at];
  // The corner that is alone on its side
  let lone = select(select(2u, 1u, is_lit.y != is_lit.z && is_lit.y != is_lit.x), 0u, is_lit.x != is_lit.y && is_lit.x != is_lit.z);
  let one = (lone + 1u) % 3u;
  let other = (lone + 2u) % 3u;
  let to_one = facing[lone] / (facing[lone] - facing[one]);
  let to_other = facing[lone] / (facing[lone] - facing[other]);
  var weights = vec3f();
  var second = vec3f();

  weights[lone] = 1.0 - to_one;
  weights[one] = to_one;
  second[lone] = 1.0 - to_other;
  second[other] = to_other;
  let line = triangle.ab * (second.y - weights.y) + triangle.ac * (second.z - weights.z);

  weights = (weights + second) * 0.5;
  let point = triangle.a + triangle.ab * weights.y + triangle.ac * weights.z;
  var normal = normalize(corners[0].xyz * weights.x + corners[1].xyz * weights.y + corners[2].xyz * weights.z);

  // How fast the skin turns away from the radar
  let across = cross(triangle.ab, triangle.ac);
  let slope = (cross(triangle.ac, across) * (facing.y - facing.x) + cross(across, triangle.ab) * (facing.z - facing.x)) / dot(across, across);
  let bend = abs(dot(slope, view.toward));
  let width = length(line - view.toward * dot(line, view.toward));

  if width < 1e-6 || bend < 1e-3 {
    return;
  }
  // The side of the skin that it is outside of: where the lit part comes first, it is convex
  normal *= sign(dot(slope, view.toward));
  if !is_seen(point, normal) {
    return;
  }
  let walk = creep(point, normal, looks[view.first_look].w);

  if !walk.is_through || !is_seen(walk.point, walk.normal) {
    return;
  }
  let sizes = vec2f(
    dot(view.horizontal, normal) * dot(view.horizontal, walk.normal),
    dot(view.vertical, normal) * dot(view.vertical, walk.normal),
  );
  let sideways = cross(walk.normal, walk.along);
  let astray = dot(walk.along - view.toward, sideways) * width;
  let size = 1.93 * triangle.reflection * width * pow(bend * walk.bend, -1.0 / 6.0) * 0.7937 * sqrt(abs(walk.spread));
  // A quarter of a wave where they cross
  let crossing = select(PI / 6.0, PI * 2.0 / 3.0, walk.spread < 0.0);

  for (var look = view.first_look; look < view.end_look; look++) {
    let number = looks[look].w;
    let root = pow(number, 1.0 / 3.0);
    let depth = root * walk.depth;
    let phase = number * (walk.path - dot(looks[look].xyz, point + walk.point)) + 0.5094 * depth - crossing;
    let skin = shade(triangle.skin, number, 1.0).zw;
    let amplitude = times(cis(phase), skin) * (size * root * exp(-0.8823 * depth) * sinc(number * astray * 0.5));

    add(invocation, look, 0u, amplitude * sizes.x, amplitude * sizes.y);
    add(invocation, look, 1u, amplitude * sizes.x, amplitude * sizes.y);
  }
}


// Follows the skin away from the radar until it faces it again.
fn creep(start: vec3f, normal: vec3f, number: f32) -> Walk {
  let root = pow(number, 1.0 / 3.0);
  let least = 0.1 / number;
  var walk = Walk(start, normal, -view.toward, 0.0, 0.0, 0.0, 1.0, false);
  var step = 1.0 / number;
  var spreading = 0.0;

  for (var count = 0u; count < MOST_STEPS; count++) {
    let lift = step * 0.5;
    let above = walk.point + walk.along * step + walk.normal * lift;
    let hit = trace(above, -walk.normal, false);
    var is_kept = hit.triangle != 0xffffffffu && hit.distance < 2.0 * lift;
    var next = vec3f();
    var turn = 0.0;

    if is_kept {
      next = normal_at(hit.triangle, above - walk.normal * hit.distance, walk.normal);
      turn = asin(clamp(dot(next, walk.along), -1.0, 1.0));
      is_kept = turn < 0.4 && turn > -0.4;
    }
    if !is_kept {
      step *= 0.5;
      if step < least {
        return walk;
      }
      continue;
    }
    let point = above - walk.normal * hit.distance;
    let went = distance(point, walk.point);

    if turn > 0.0 {
      walk.depth += 0.7937 * pow(turn * turn * max(went, turn * LEAST_ROUND / number), 1.0 / 3.0);
    }
    walk.path += went * (1.0 + turn * turn / 24.0);
    walk.point = point;
    walk.normal = next;
    walk.along = normalize(walk.along - next * dot(walk.along, next));
    walk.bend = max(turn / went, 1e-3);
    // Neighbours turn toward each other where the skin is round both ways
    spreading -= turn / went * bend_across(hit.triangle, cross(next, walk.along), next) * walk.spread * went;
    walk.spread += spreading * went;
    if root * walk.depth > MOST_DEPTH {
      return walk;
    }
    if count > 0u && dot(walk.normal, view.toward) > 0.0 && dot(walk.along, view.toward) > 0.0 {
      walk.is_through = true;
      return walk;
    }
    if abs(turn) < 0.12 {
      step *= 1.5;
    }
  }

  return walk;
}

// How fast a triangle's normals turn away sideways, radians a metre.
fn bend_across(at: u32, sideways: vec3f, like: vec3f) -> f32 {
  let triangle = triangles[at];
  let across = cross(triangle.ab, triangle.ac);
  let scale = 1.0 / dot(across, across);
  let u = dot(cross(sideways, triangle.ac), across) * scale;
  let v = dot(cross(triangle.ab, sideways), across) * scale;
  let corners = normals[at].corners;
  let turning = (corners[1].xyz - corners[0].xyz) * u + (corners[2].xyz - corners[0].xyz) * v;

  return dot(turning, sideways) * sign(dot(corners[0].xyz, like));
}

fn normal_at(at: u32, point: vec3f, like: vec3f) -> vec3f {
  let triangle = triangles[at];
  let across = cross(triangle.ab, triangle.ac);
  let to = point - triangle.a;
  let scale = 1.0 / dot(across, across);
  let u = dot(cross(to, triangle.ac), across) * scale;
  let v = dot(cross(triangle.ab, to), across) * scale;
  let corners = normals[at].corners;
  let normal = normalize(corners[0].xyz * (1.0 - u - v) + corners[1].xyz * u + corners[2].xyz * v);

  return select(normal, -normal, dot(normal, like) < 0.0);
}
