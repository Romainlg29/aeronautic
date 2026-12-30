//! What an aircraft's own airframe hides from its pilot, its radar or its missile warning.
//!
//! A `.blind` file is written by `aeronautic-blind-spot-capture` and read here where it
//! lies: nothing is unpacked, copied or allocated. A lookup only adds, multiplies, divides
//! and compares, so a server and a page get the same bits.
//!
//! ```no_run
//! use aeronautic_blind_spots::{BlindSpots, from_gltf};
//!
//! # let bytes: &[u8] = &[];
//! // In an app: static JET: &[u8] = include_bytes!("jet.blind");
//! let jet = BlindSpots::parse(bytes)?;
//! let (state, pilot) = (jet.state("clean").unwrap(), jet.sensor("pilot").unwrap());
//!
//! // From the jet to the other aircraft, in the jet's own frame, of any length
//! let is_seen = jet.sees(state, pilot, from_gltf([0.0, -1.0, -1.0]));
//! # Ok::<(), aeronautic_blind_spots::ParseError>(())
//! ```
#![forbid(unsafe_code)]

mod encode;
mod parse;

pub use aeronautic_signature::{direction, from_gltf, place};
pub use encode::{Contents, encode};
pub use parse::{BlindSpots, ParseError, Sensor};

/// What an entry holds when all of it is clear. Two entries share a byte.
pub const CLEAR: u8 = 15;
