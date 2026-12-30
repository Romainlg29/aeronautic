//! What the radar cross-section and the infrared signature share: the aircraft's frame,
//! and the square that the directions round it are mapped to. No dependencies.
#![forbid(unsafe_code)]

mod map;

pub use map::{direction, place};

/// Turns a direction in the frame of a glTF aircraft, whose nose points to -z, into the
/// files': x aft, y up, z along the left wing.
pub fn from_gltf([x, y, z]: [f32; 3]) -> [f32; 3] {
    [z, y, -x]
}
