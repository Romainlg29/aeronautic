// What a sharp edge adds to physical optics: Ufimtsev's fringe wave of a wedge, for a
// radar that hears its own echo. Also from past the horizon, where a wave clings to the skin.

@group(0) @binding(5) var<storage, read> edges: array<Edge>;

// The least height at which to look over what stands ahead, metres, and how often to look
const LEAST_HEIGHT: f32 = 5e-4;
const MOST_CLIMBS: u32 = 14u;
// The cube of how deep in the shadow an edge can be, in Fock's lengths: 30 dB down
const MOST_SHADOW: f32 = 10.0;
// The sine of how far below the horizon an edge is still reached
const DEEPEST: f32 = 0.95;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  for (var step = 0u; step < view.steps; step++) {
    let at = view.first + id.x + step * view.invocations;

    if at >= view.count {
      return;
    }
    let across = vec2f(dot(view.toward, edges[at].into), dot(view.toward, edges[at].out));

    // End on, it sends nothing back
    if length(across) >= 0.02 {
      light(id.x, at, across);
      creep(id.x, at);
    }
  }
}

fn light(invocation: u32, at: u32, across: vec2f) {
  let edge = edges[at];
  let outside = edge.outside * PI;
  var angle = atan2(across.y, across.x);

  angle = select(angle, angle + TAU, angle < 0.0);
  if angle > outside {
    return;
  }
  let bisector = edge.into * cos(outside * 0.5) + edge.out * sin(outside * 0.5);
  var sight = look_out(edge.middle, bisector);

  if !sight.is_clear {
    return;
  }
  // Where a face is square to the radar, two infinities cancel: step beside it
  let opposite = outside - angle;

  angle += select(0.0, 1e-2, abs(cos(angle)) < 5e-3 || abs(cos(opposite)) < 5e-3);

  let parallel = normalize(edge.along - view.toward * dot(edge.along, view.toward));
  let turn = vec2f(dot(view.horizontal, parallel), dot(view.vertical, parallel));
  let coefficients = fringe(angle, outside, edge.outside);
  // What the faces that the wave strikes send back, head on: measured panes and coats fit that
  // better than their own angle
  let is_first_lit = angle < PI;
  let is_other_lit = opposite < PI;

  for (var look = 0u; look < view.looks; look++) {
    let number = looks[look].w;
    let first = shade(edge.skin, number, 1.0);
    let other = shade(edge.other_skin, number, 1.0);
    let faces = (select(other, first, is_first_lit) + select(first, other, is_other_lit)) * 0.5;
    let both = send_back(&sight, number, faces * coefficients.xxyy, turn);
    let amplitude = whole_of(edge, look, 0.0);

    add_both(invocation, look, times(amplitude, both.xy), times(amplitude, both.zw));
  }
}

// An edge's own size and phase for a look, with so many more metres to go.
fn whole_of(edge: Edge, look: u32, more: f32) -> vec2f {
  let wave = looks[look].xyz * (-2.0 * looks[look].w);
  let size = SCALE * edge.reflection * length(edge.along) * sinc(dot(wave, edge.along) * 0.5);

  return cis(dot(wave, edge.middle) + looks[look].w * more) * size;
}

fn add_both(invocation: u32, look: u32, horizontal: vec2f, vertical: vec2f) {
  add(invocation, look, 0u, horizontal, vertical);
  add(invocation, look, 1u, horizontal, vertical);
}

// A wave whose field is square to a surface clings to it past the horizon. So an edge that
// the skin ahead hides is still reached, and sends the wave back the same way.
fn creep(invocation: u32, at: u32) {
  let edge = edges[at];
  let outside = edge.outside * PI;
  let coefficient = fringe(0.0, outside, edge.outside).y;

  for (var face = 0u; face < 2u; face++) {
    let normal = select(edge.out, edge.into * sin(outside) - edge.out * cos(outside), face == 1u);
    let below = -dot(normal, view.toward);

    // Only what an edge's own face hides
    if below < 0.0 || below > DEEPEST {
      continue;
    }
    let up = normalize(normal + view.toward * below);
    let horizon = climb(edge.middle, up);

    if horizon.x < 0.0 {
      continue;
    }
    let away = max(horizon.y, 1e-3);
    // On an arc the straight way to its top is half as steep as the arc's end
    let bend = max(2.0 * horizon.x / away, 1e-4);
    let squares = vec2f(dot(view.horizontal, up), dot(view.vertical, up));

    for (var look = 0u; look < view.looks; look++) {
      let number = looks[look].w;
      let clinging = cling(number, away / bend, bend);
      let skin = shade(select(edge.skin, edge.other_skin, face == 1u), number, 1.0).zw;
      let amplitude = times(whole_of(edge, look, away * bend * bend / 3.0), skin)
        * (coefficient * clinging * clinging);

      add_both(invocation, look, amplitude * squares.x * squares.x, amplitude * squares.y * squares.y);
    }
  }
}

// How much of a wave's field is left on a skin past the horizon, by its radius and how far it
// has turned, over what lies on a lit skin: Fock's function.
fn cling(number: f32, radius: f32, turned: f32) -> f32 {
  let depth = pow(max(number * radius, LEAST_ROUND) * 0.5, 1.0 / 3.0) * turned;

  return 0.915 * exp(-0.8823 * depth) * (1.0 - 0.235 * exp(-2.0 * depth));
}

// How high above a point the way to the radar is free, and how far off what stands highest
// in it is. Below 0 when that is too high to matter.
fn climb(point: vec3f, up: vec3f) -> vec2f {
  let number = looks[0].w;
  var low = 0.0;
  // Where most that is hidden can be given up at once
  var high = sqrt(25.0 / number);
  var away = 0.0;
  var is_free_above = false;

  for (var count = 0u; count < MOST_CLIMBS; count++) {
    let height = select(high, sqrt(max(low, LEAST_HEIGHT) * high), is_free_above);
    let hit = trace(point + up * height + view.toward * LIFT, view.toward, false);

    if hit.triangle != 0xffffffffu {
      if 2.0 * number * height * height > MOST_SHADOW * hit.distance {
        return vec2f(-1.0);
      }
      low = height;
      away = hit.distance;
      high = select(height * 2.0, high, is_free_above);
    } else {
      high = height;
      is_free_above = true;
    }
    if is_free_above && high < max(low, LEAST_HEIGHT) * 1.06 {
      break;
    }
  }

  return select(vec2f(-1.0), vec2f(high, away), is_free_above);
}

// How much comes back of a field along the edge, and of one square to it, without
// what physical optics has already counted
fn fringe(angle: f32, outside: f32, number: f32) -> vec2f {
  let turn = PI / number;
  let front = sin(turn) / number;
  let steady = front / (cos(turn) - 1.0);
  let swinging = front / (cos(turn) - cos(2.0 * angle / number));
  let other = outside - angle;
  var counted = 0.0;

  if angle < PI {
    counted += 0.5 * tan(angle);
  }
  if other < PI {
    counted += 0.5 * tan(other);
  }

  return vec2f(steady - swinging - counted, -steady - swinging - counted);
}
