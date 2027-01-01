//! Reads a `.glb` as far as its shape goes.
mod accessors;
mod animations;
mod container;
mod planes;
mod scene;
mod views;

pub(crate) use animations::{Clip, Track};
pub(crate) use scene::{Primitive, read};
