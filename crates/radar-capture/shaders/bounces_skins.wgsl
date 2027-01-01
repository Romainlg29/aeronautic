// The second bounce and those after it, where not all is metal: as `bounces.wgsl`, but a
// ray's fields are complex and kept for some frequencies of a band. A skin turns them by
// its response, and at a pane of glass a ray goes on or is thrown back by chance.

const NUMBERS: u32 = 8u;

struct Ray {
  start: vec3f,
  along: vec3f,
  path: f32,
  // The sides of its tube
  side: vec3f,
  other_side: vec3f,
  // Two ways square to it, which its fields are measured along
  first: vec3f,
  second: vec3f,
  strength: f32,
  // Whether it still goes the way that it came in, through glass only
  is_straight: bool,
}

// Of each frequency: how much of the horizontal and the vertical field that came in is along
// each of the ray's two ways
var<private> fields: array<Fields, NUMBERS>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  for (var step = 0u; step < view.steps; step++) {
    let at = view.first + id.x + step * view.invocations;

    if at >= view.count {
      return;
    }
    let column = f32(at % view.columns) + 0.5;
    let row = f32(at / view.columns) + 0.5;

    follow(id.x, at, view.corner + view.right * column + view.down * row);
  }
}

fn follow(invocation: u32, at: u32, corner: vec3f) {
  var ray = Ray(
    corner,
    -view.toward,
    dot(-view.toward, corner),
    view.right,
    view.down,
    view.horizontal,
    view.vertical,
    1.0,
    true,
  );

  for (var number = 0u; number < NUMBERS; number++) {
    fields[number] = Fields(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0));
  }
  for (var bounce = 1u; bounce <= view.bounces; bounce++) {
    let hit = trace(ray.start, ray.along, false);

    if hit.triangle == 0xffffffffu {
      return;
    }
    var normal = normal_of(hit.triangle);

    normal = select(normal, -normal, dot(normal, ray.along) > 0.0);
    ray.start += ray.along * hit.distance;
    ray.path += hit.distance;

    let triangle = triangles[hit.triangle];
    let chance = random(vec3u(at, view.seed + view.half, bounce)).x;
    let is_through = chance < triangle.through;

    if is_through {
      face(&ray, normal);
      meet(&ray, triangle.skin, 1u, normal, 1.0 / triangle.through);
      ray.start += ray.along * LIFT;
      ray.path += LIFT;
      continue;
    }
    ray.strength *= triangle.reflection;
    if triangle.skin > 0u {
      face(&ray, normal);
      meet(&ray, triangle.skin, 0u, normal, 1.0 / (1.0 - triangle.through));
    }
    if ray.strength < 1e-3 || is_spent() {
      return;
    }
    // The facets have the first bounce already
    if !ray.is_straight && dot(normal, view.toward) > 0.0 {
      send(invocation, &ray, normal);
    }
    turn_back(&ray, normal);
  }
}

// Turns the two ways that the fields are measured along, the first of them square to the
// plane in which a surface turns the ray.
fn face(ray: ptr<function, Ray>, normal: vec3f) {
  let across = cross((*ray).along, normal);
  let size = length(across);

  if size < 1e-4 {
    return;
  }
  let first = across / size;
  let second = cross((*ray).along, first);
  let one = vec2f(dot(first, (*ray).first), dot(first, (*ray).second));
  let two = vec2f(dot(second, (*ray).first), dot(second, (*ray).second));

  for (var number = 0u; number < NUMBERS; number++) {
    let old = fields[number];

    fields[number] = Fields(
      vec4f(old.first.xy * one.x + old.first.zw * one.y, old.first.xy * two.x + old.first.zw * two.y),
      vec4f(old.second.xy * one.x + old.second.zw * one.y, old.second.xy * two.x + old.second.zw * two.y),
    );
  }
  (*ray).first = first;
  (*ray).second = second;
}

fn meet(ray: ptr<function, Ray>, skin: u32, way: u32, normal: vec3f, scale: f32) {
  let cosine = abs(dot(normal, (*ray).along));

  for (var number = 0u; number < NUMBERS; number++) {
    let response = respond(skin, way, view.least_number + f32(number) * view.number_step, cosine) * scale;
    let old = fields[number];

    fields[number] = Fields(
      vec4f(times(response.xy, old.first.xy), times(response.zw, old.first.zw)),
      vec4f(times(response.xy, old.second.xy), times(response.zw, old.second.zw)),
    );
  }
}

fn is_spent() -> bool {
  let middle = fields[NUMBERS / 2u];

  return dot(middle.first, middle.first) + dot(middle.second, middle.second) < 2e-6;
}

// The currents that the ray makes where it strikes, heard at the radar.
fn send(invocation: u32, ray: ptr<function, Ray>, normal: vec3f) {
  let along = (*ray).along;
  let point = (*ray).start;
  var sight = look_out(point, normal);

  if !sight.is_clear {
    return;
  }
  // A tube that grazes a surface would cover more of it than there is
  let slope = min(dot(normal, along), -0.05);
  let foot = (*ray).side - along * (dot(normal, (*ray).side) / slope);
  let other_foot = (*ray).other_side - along * (dot(normal, (*ray).other_side) / slope);
  let size = SCALE * (*ray).strength * length(view.right) * length(view.down) / -slope;
  let first = cross(normal, cross(along, (*ray).first));
  let second = cross(normal, cross(along, (*ray).second));
  let level = vec2f(dot(first, view.horizontal), dot(second, view.horizontal));
  let upright = vec2f(dot(first, view.vertical), dot(second, view.vertical));

  for (var look = view.first_look; look < view.end_look; look++) {
    let middle = looks[look].xyz;
    let number = looks[look].w;
    // Where a radar would listen for this look, if the wave still came from here
    let back = middle * (2.0 * dot(middle, view.toward)) - view.toward;
    let wave = (along - back) * number;
    let phase = cis(number * ((*ray).path - dot(back, point)));
    let spread = sinc(dot(wave, foot) * 0.5) * sinc(dot(wave, other_foot) * 0.5);
    let amplitude = vec2f(-phase.y, phase.x) * (size * number * spread);
    let old = fields_at(number);
    let out = send_out(&sight, number, Fields(
      vec4f(old.first.xy * level.x + old.first.zw * level.y, old.first.xy * upright.x + old.first.zw * upright.y),
      vec4f(old.second.xy * level.x + old.second.zw * level.y, old.second.xy * upright.x + old.second.zw * upright.y),
    ));

    add(invocation, look, view.half, times(amplitude, out.first.xy), times(amplitude, out.second.zw));
  }
}

fn fields_at(number: f32) -> Fields {
  let across = clamp((number - view.least_number) / view.number_step, 0.0, f32(NUMBERS - 1u));
  let low = min(u32(across), NUMBERS - 2u);
  let part = across - f32(low);

  return Fields(
    mix(fields[low].first, fields[low + 1u].first, part),
    mix(fields[low].second, fields[low + 1u].second, part),
  );
}

fn turn_back(ray: ptr<function, Ray>, normal: vec3f) {
  (*ray).along = reflect((*ray).along, normal);
  (*ray).side = reflect((*ray).side, normal);
  (*ray).other_side = reflect((*ray).other_side, normal);
  (*ray).first = -reflect((*ray).first, normal);
  (*ray).second = -reflect((*ray).second, normal);
  (*ray).start += normal * LIFT;
  (*ray).path += dot((*ray).along, normal) * LIFT;
  (*ray).is_straight = false;
}
