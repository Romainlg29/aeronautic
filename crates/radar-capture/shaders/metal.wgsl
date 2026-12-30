// What `skins.wgsl` has, for a model that is all metal or swallows as much from any angle.

struct Sight {
  is_clear: bool,
}

fn look_out(point: vec3f, normal: vec3f) -> Sight {
  return Sight(is_seen(point, normal));
}

fn shade(skin: u32, number: f32, cosine: f32) -> vec4f {
  return vec4f(1.0, 0.0, 1.0, 0.0);
}

fn send_back(sight: ptr<function, Sight>, number: f32, back: vec4f, turn: vec2f) -> vec4f {
  let squares = turn * turn;

  return vec4f(
    back.xy * squares.x + back.zw * squares.y,
    back.xy * squares.y + back.zw * squares.x,
  );
}
