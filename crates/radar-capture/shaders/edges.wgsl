// What a sharp edge adds to physical optics: Ufimtsev's fringe wave of a wedge, for a
// radar that hears its own echo.

@group(0) @binding(5) var<storage, read> edges: array<Edge>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  for (var step = 0u; step < view.steps; step++) {
    let at = view.first + id.x + step * view.invocations;

    if at >= view.count {
      return;
    }
    let edge = edges[at];
    let across = vec2f(dot(view.toward, edge.into), dot(view.toward, edge.out));
    let square = length(across);

    // End on, it sends nothing back
    if square < 0.02 {
      continue;
    }
    let outside = edge.outside * PI;
    var angle = atan2(across.y, across.x);

    angle = select(angle, angle + TAU, angle < 0.0);
    if angle > outside {
      continue;
    }
    let bisector = edge.into * cos(outside * 0.5) + edge.out * sin(outside * 0.5);

    if !is_seen(edge.middle, bisector) {
      continue;
    }
    // Where a face is square to the radar, two infinities cancel: step beside it
    let other = outside - angle;

    angle += select(0.0, 1e-2, abs(cos(angle)) < 5e-3 || abs(cos(other)) < 5e-3);

    let coefficients = fringe(angle, outside, edge.outside);
    let length = length(edge.along);
    let tangent = edge.along / length;
    let parallel = normalize(tangent - view.toward * dot(tangent, view.toward));
    let square_on = cross(view.toward, parallel);
    let h = vec2f(dot(view.horizontal, parallel), dot(view.horizontal, square_on));
    let v = vec2f(dot(view.vertical, parallel), dot(view.vertical, square_on));
    let sizes = vec2f(dot(h * h, coefficients), dot(v * v, coefficients));
    let scale = SCALE * edge.reflection * length;

    for (var look = 0u; look < view.looks; look++) {
      let wave = looks[look].xyz * (-2.0 * looks[look].w);
      let amplitude = cis(dot(wave, edge.middle)) * (sinc(dot(wave, edge.along) * 0.5) * scale);

      add(id.x, look, 0u, amplitude * sizes.x, amplitude * sizes.y);
      add(id.x, look, 1u, amplitude * sizes.x, amplitude * sizes.y);
    }
  }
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
