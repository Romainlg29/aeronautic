//! Works out how an aircraft flies from its 3D model alone: what the air pushes it with
//! and turns it by, at any speed up to Mach 2.5 and any angle, with any stick. The result
//! is an [`aeronautic_flight_data::FlightData`], for a small file.
//!
//! Why each part is as it is, and what it was checked against, is in
//! `docs/design/flight-capture.md`.
mod additions;
mod airflow;
mod assumed;
mod body;
mod boom;
mod camber;
mod capture;
mod controls;
mod fins;
mod lattice;
mod layers;
mod linear;
mod loads;
mod planform;
mod polar;
mod rig;
#[cfg(test)]
mod shapes;
mod spread;
mod strips;
mod subsonic;
mod supersonic;
mod view;

pub use additions::{Change, Drags, Piece};
pub use body::Inlet;
pub use capture::{Captured, GEAR, Settings, at_once, capture};
pub use controls::{Hand, Kind, MovingPart};
pub use fins::Fins;
pub use planform::Trapezoid;
pub use rig::{change, find as find_parts, own_axes};
pub use view::Triangle;
