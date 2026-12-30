//! Works out from an aircraft's 3D model what of it touches the ground and what it runs
//! into: its wheels, the points of its skin that flat ground can reach, and convex hulls.
//! The result is an [`aeronautic_collision_shape::CollisionShape`], for a small file.
//!
//! Places are in the aircraft's own axes: x right, y up and z aft of the model's origin.
//! Why each part is as it is, and how close it comes, is in
//! `docs/design/collision-capture.md`.
mod capture;
mod cut;
mod fit;
mod hull;
mod pieces;
mod solid;
mod strikes;
mod wheels;

pub use capture::{Addition, Settings, capture};
pub use fit::{Fit, fit};
pub use hull::Hull;
pub use wheels::{find_wheels, wheel_triangles};
