//! Captures which part of an aircraft a round or a fragment reaches, from its 3D model:
//! the model's triangles in a grid of cells, each with the part that is in it.
//!
//! The reasons and the measurements are in `docs/design/hit-map.md`.
pub mod capture;
pub mod cells;
pub mod parts;
