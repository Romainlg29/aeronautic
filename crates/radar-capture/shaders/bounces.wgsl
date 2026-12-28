// The second bounce and those after it: a grid of rays, each a tube of the radar's wave
// that is thrown from surface to surface. The currents it makes at each send some of it
// back to the radar, when nothing is in between.

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  for (var step = 0u; step < view.steps; step++) {
    let at = view.first + id.x + step * view.invocations;

    if at >= view.count {
      return;
    }
    let column = f32(at % view.columns) + 0.5;
    let row = f32(at / view.columns) + 0.5;

    follow(id.x, view.corner + view.right * column + view.down * row);
  }
}

fn follow(invocation: u32, corner: vec3f) {
  var start = corner;
  var along = -view.toward;
  var path = dot(along, start);
  var side = view.right;
  var other_side = view.down;
  var horizontal = view.horizontal;
  var vertical = view.vertical;
  var strength = 1.0;
  let tube = length(view.right) * length(view.down);

  for (var bounce = 1u; bounce <= view.bounces; bounce++) {
    let hit = trace(start, along, false);

    if hit.triangle == 0xffffffffu {
      return;
    }
    var normal = normalize(cross(triangles[hit.triangle].ab, triangles[hit.triangle].ac));
    let point = start + along * hit.distance;

    normal = select(normal, -normal, dot(normal, along) > 0.0);
    path += hit.distance;
    strength *= triangles[hit.triangle].reflection;
    if strength < 1e-3 {
      return;
    }
    // The facets have the first bounce already
    if bounce > 1u && dot(normal, view.toward) > 0.0 && is_seen(point, normal) {
      // A tube that grazes a surface would cover more of it than there is
      let slope = min(dot(normal, along), -0.05);
      let foot = side - along * (dot(normal, side) / slope);
      let other_foot = other_side - along * (dot(normal, other_side) / slope);
      let size = SCALE * strength * tube / -slope;
      let currents = vec2f(
        dot(cross(normal, cross(along, horizontal)), view.horizontal),
        dot(cross(normal, cross(along, vertical)), view.vertical),
      );

      for (var look = 0u; look < view.looks; look++) {
        let middle = looks[look].xyz;
        let number = looks[look].w;
        // Where a radar would listen for this look, if the wave still came from here
        let back = middle * (2.0 * dot(middle, view.toward)) - view.toward;
        let wave = (along - back) * number;
        let phase = cis(number * (path - dot(back, point)));
        let spread = sinc(dot(wave, foot) * 0.5) * sinc(dot(wave, other_foot) * 0.5);
        let amplitude = vec2f(-phase.y, phase.x) * (size * number * spread);

        add(invocation, look, view.half, amplitude * currents.x, amplitude * currents.y);
      }
    }

    along = reflect(along, normal);
    side = reflect(side, normal);
    other_side = reflect(other_side, normal);
    horizontal = -reflect(horizontal, normal);
    vertical = -reflect(vertical, normal);
    start = point + normal * LIFT;
    path += dot(along, normal) * LIFT;
  }
}
