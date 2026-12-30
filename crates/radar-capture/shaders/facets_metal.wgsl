fn light(invocation: u32, at: u32, normal: vec3f) {
  let facet = facets[at];
  var is_lit = array<bool, 2>();

  for (var half = 0u; half < 2u; half++) {
    is_lit[half] = is_seen(point_on(facet, at, half), normal);
  }
  if !is_lit[0] && !is_lit[1] {
    return;
  }
  let size = SCALE * facet.reflection * abs(dot(cross(facet.ab, facet.ac), view.toward));

  for (var look = 0u; look < view.looks; look++) {
    let amplitude = whole_of(facet, look, size);

    for (var half = 0u; half < 2u; half++) {
      if is_lit[half] {
        add(invocation, look, half, amplitude, amplitude);
      }
    }
  }
}
