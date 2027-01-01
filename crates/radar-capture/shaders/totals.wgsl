// Adds up what the invocations summed, and clears their sums for the next view.

@group(0) @binding(5) var<storage, read_write> totals: array<vec2f>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let stride = view.looks * 4u;

  if id.x >= stride {
    return;
  }
  var total = vec2f();

  for (var invocation = 0u; invocation < view.invocations; invocation++) {
    let at = invocation * stride + id.x;

    total += sums[at];
    sums[at] = vec2f();
  }
  totals[id.x] = total;
}
