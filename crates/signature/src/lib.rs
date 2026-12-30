//! What the radar cross-section, the infrared and the visual signature share: the aircraft's
//! frame, the square that the directions round it are mapped to, and how a byte stands for
//! an area. No dependencies.
#![forbid(unsafe_code)]

mod levels;
mod map;

pub use levels::{LEAST_SQUARE_METERS, SQUARE_METERS, encode_square_meters};
pub use map::{direction, place};

/// Turns a direction in the frame of a glTF aircraft, whose nose points to -z, into the
/// files': x aft, y up, z along the left wing.
pub fn from_gltf([x, y, z]: [f32; 3]) -> [f32; 3] {
    [z, y, -x]
}
