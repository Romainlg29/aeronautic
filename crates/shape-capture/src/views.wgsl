// One view, looking down an axis, a pixel to a cell

struct View {
  // From metres to clip space, for each clip axis: which coordinate, then how
  axes: mat3x3f,
  offset: vec3f,
}

@group(0) @binding(0) var<uniform> view: View;

@vertex
fn place(@location(0) meters: vec3f) -> @builtin(position) vec4f {
  return vec4f(view.axes * meters + view.offset, 1.0);
}
