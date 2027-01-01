fn light(invocation: u32, at: u32, normal: vec3f) {
  let facet = facets[at];
  let turn = turn_of(normal);
  let facing = dot(normal, view.toward);
  let size = SCALE * facet.reflection * abs(dot(cross(facet.ab, facet.ac), view.toward));

  for (var half = 0u; half < 2u; half++) {
    var sight = look_out(point_on(facet, at, half), normal);

    if !sight.is_clear {
      continue;
    }
    for (var look = 0u; look < view.looks; look++) {
      let amplitude = whole_of(facet, look, size);

      if facet.skin == 0u && sight.panes == 0u {
        add(invocation, look, half, amplitude, amplitude);
        continue;
      }
      let number = looks[look].w;
      var back = vec4f(1.0, 0.0, 1.0, 0.0);

      if facet.skin > 0u {
        back = respond(facet.skin, 0u, number, facing);
      }
      let both = send_back(&sight, number, back, turn);

      add(invocation, look, half, times(amplitude, both.xy), times(amplitude, both.zw));
    }
  }
}
