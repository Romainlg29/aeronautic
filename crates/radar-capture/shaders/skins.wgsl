// What a wave meets that is not bare metal: a skin's response, and the panes of glass
// between a point and the radar. Only compiled where a model has such skins.

// A field's two parts, for each of the two that came in: a 2 by 2 matrix of complex numbers
struct Fields {
  // Of the horizontal field that came in, and of the vertical one
  first: vec4f,
  second: vec4f,
}

const MOST_PANES: u32 = 4u;

struct Sight {
  is_clear: bool,
  panes: u32,
  skins: array<u32, MOST_PANES>,
  // What part of the way to the grazing angle, and how each pane is turned about the way
  // to the radar: the parts of the field square to its plane
  cosines: array<f32, MOST_PANES>,
  turns: array<vec2f, MOST_PANES>,
}

// `way` is 0 for what comes back, and 1 for what goes through.
fn respond(skin: u32, way: u32, number: f32, cosine: f32) -> vec4f {
  let plan = responses[0];
  let numbers = u32(plan.z);
  let angles = u32(plan.w);
  let across = clamp((number - plan.x) * plan.y, 0.0, plan.z - 1.0);
  let down = clamp(cosine, 0.0, 1.0) * (plan.w - 1.0);
  let column = min(u32(across), numbers - 2u);
  let row = min(u32(down), angles - 2u);
  let first = 1u + (((skin - 1u) * numbers + column) * angles + row) * 2u + way;
  let next = first + angles * 2u;
  let part = down - f32(row);

  return mix(
    mix(responses[first], responses[first + 2u], part),
    mix(responses[next], responses[next + 2u], part),
    across - f32(column),
  );
}

// What a surface sends back, metal or not.
fn shade(skin: u32, number: f32, cosine: f32) -> vec4f {
  if skin == 0u {
    return vec4f(1.0, 0.0, 1.0, 0.0);
  }

  return respond(skin, 0u, number, cosine);
}

// The part of the horizontal and of the vertical field that is square to the plane in which
// a surface turns the radar's wave.
fn turn_of(normal: vec3f) -> vec2f {
  let square = cross(view.toward, normal);
  let turn = vec2f(dot(square, view.horizontal), dot(square, view.vertical));
  let length = length(turn);

  // Head on, any will do
  return select(vec2f(1.0, 0.0), turn / length, length > 1e-4);
}

// What a skin does to each of two fields that are given as a horizontal and a vertical part.
fn turned_by(response: vec4f, turn: vec2f, fields: Fields) -> Fields {
  let both = turn.x * turn.y;
  let level = response.xy * (turn.x * turn.x) + response.zw * (turn.y * turn.y);
  let upright = response.xy * (turn.y * turn.y) + response.zw * (turn.x * turn.x);
  let mixed = (response.xy - response.zw) * both;

  return Fields(
    vec4f(
      times(level, fields.first.xy) + times(mixed, fields.first.zw),
      times(mixed, fields.first.xy) + times(upright, fields.first.zw),
    ),
    vec4f(
      times(level, fields.second.xy) + times(mixed, fields.second.zw),
      times(mixed, fields.second.xy) + times(upright, fields.second.zw),
    ),
  );
}

// From a point just off a surface to the radar, through glass.
fn look_out(point: vec3f, normal: vec3f) -> Sight {
  var sight: Sight;
  var start = point + (normal + view.toward) * LIFT;

  sight.is_clear = trace(start, view.toward, true).triangle == 0xffffffffu;
  while !sight.is_clear {
    let hit = trace(start, view.toward, false);

    if hit.triangle == 0xffffffffu {
      sight.is_clear = true;
      break;
    }
    if triangles[hit.triangle].through == 0.0 || sight.panes == MOST_PANES {
      break;
    }
    let pane = normal_of(hit.triangle);

    sight.skins[sight.panes] = triangles[hit.triangle].skin;
    sight.cosines[sight.panes] = abs(dot(pane, view.toward));
    sight.turns[sight.panes] = turn_of(pane);
    sight.panes += 1u;
    start += view.toward * (hit.distance + LIFT);
  }

  return sight;
}

// Takes fields that set out toward the radar through the panes.
fn send_out(sight: ptr<function, Sight>, number: f32, fields: Fields) -> Fields {
  var out = fields;

  for (var pane = 0u; pane < (*sight).panes; pane++) {
    out = turned_by(respond((*sight).skins[pane], 1u, number, (*sight).cosines[pane]), (*sight).turns[pane], out);
  }

  return out;
}

// What a skin sends straight back to the radar, on the way in and out through the panes.
fn send_back(sight: ptr<function, Sight>, number: f32, back: vec4f, turn: vec2f) -> vec4f {
  // The horizontal and the vertical field as they arrive
  var fields = Fields(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0));

  for (var pane = (*sight).panes; pane > 0u; pane--) {
    fields = turned_by(
      respond((*sight).skins[pane - 1u], 1u, number, (*sight).cosines[pane - 1u]),
      (*sight).turns[pane - 1u],
      fields,
    );
  }
  let out = send_out(sight, number, turned_by(back, turn, fields));

  return vec4f(out.first.xy, out.second.zw);
}
