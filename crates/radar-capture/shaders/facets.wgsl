// The first bounce: the currents that the radar's wave makes on each facet it sees,
// by physical optics, added up exactly over the facet.

@group(0) @binding(5) var<storage, read> facets: array<Triangle>;

// ∫∫ e^(iφ) over the triangle u, v ≥ 0, u + v ≤ 1, for the phases at its corners
fn over_triangle(phases: vec3f) -> vec2f {
  let differences = abs(phases.yzx - phases.zxy);
  let largest = max(differences.x, max(differences.y, differences.z));

  if largest < 0.1 {
    let middle = (phases.x + phases.y + phases.z) / 3.0;
    let spread = dot(differences, differences) / 72.0;

    return cis(middle) * 0.5 * (1.0 - spread);
  }

  // From the corner across the side along which the phase turns most, for no
  // difference of two like numbers to be divided by next to nothing
  var turned = phases;

  if differences.y == largest {
    turned = phases.yzx;
  } else if differences.z == largest {
    turned = phases.zxy;
  }
  let a = turned.y - turned.x;
  let b = turned.z - turned.x;
  let along_a = cis(a * 0.5) * sinc(a * 0.5);
  let along_b = cis(b * 0.5) * sinc(b * 0.5);
  let difference = (along_b - along_a) / (b - a);

  // Over i
  return times(cis(turned.x), vec2f(difference.y, -difference.x));
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  for (var step = 0u; step < view.steps; step++) {
    let at = view.first + id.x + step * view.invocations;

    if at >= view.count {
      return;
    }
    let facet = facets[at];
    let across = cross(facet.ab, facet.ac);
    let twice_area = length(across);
    let facing = dot(across, view.toward) / twice_area;

    if abs(facing) < 1e-4 {
      continue;
    }
    let normal = across * sign(facing) / twice_area;
    var is_lit = array<bool, 2>();

    // At one point of it for each half: on average, as much as is seen of it
    for (var half = 0u; half < 2u; half++) {
      let place = random(vec3u(at, view.seed, half));
      let u = sqrt(place.x);
      let point = facet.a + facet.ab * (u * (1.0 - place.y)) + facet.ac * (u * place.y);

      is_lit[half] = is_seen(point, normal);
    }
    if !is_lit[0] && !is_lit[1] {
      continue;
    }
    let size = SCALE * facet.reflection * twice_area * abs(facing);

    for (var look = 0u; look < view.looks; look++) {
      let wave = looks[look].xyz * (-2.0 * looks[look].w);
      let start = dot(wave, facet.a);
      let phases = vec3f(start, start + dot(wave, facet.ab), start + dot(wave, facet.ac));
      let whole = over_triangle(phases) * (size * looks[look].w);
      // Times i
      let amplitude = vec2f(-whole.y, whole.x);

      for (var half = 0u; half < 2u; half++) {
        if is_lit[half] {
          add(id.x, look, half, amplitude, amplitude);
        }
      }
    }
  }
}
