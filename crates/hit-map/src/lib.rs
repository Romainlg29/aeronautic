//! Which part of an aircraft a round or a fragment reaches first, and what is behind it.
//!
//! A `.hitmap` file is written by `aeronautic-hit-map-capture` and read here where it
//! lies: nothing is unpacked, copied or allocated. Places are in the model's own frame,
//! as its `.glb` has them. A lookup only adds, multiplies, divides, compares and takes
//! square roots of 64-bit numbers, so a server and a page get the same bits.
//!
//! ```no_run
//! use aeronautic_hit_map::HitMap;
//!
//! # let bytes: &[u8] = &[];
//! // In an app: static JET: &[u8] = include_bytes!("jet.hitmap");
//! let jet = HitMap::parse(bytes)?;
//! let clean = jet.state("clean").unwrap();
//!
//! // A round's way through one tick, in the jet's own frame
//! if let Some(hit) = jet.trace(clean, [0.0, 9.0, 4.0], [0.0, -9.0, 4.0], None) {
//!     println!("{} at {:?}", jet.part_name(hit.part), hit.position);
//!
//!     // And what is within half a metre behind it
//!     let [x, y, z] = hit.position;
//!     let behind = jet.trace(clean, hit.position, [x, y - 0.5, z], Some(hit.part));
//! }
//! # Ok::<(), aeronautic_hit_map::ParseError>(())
//! ```
#![forbid(unsafe_code)]

mod burst;
mod encode;
mod parse;
mod trace;

pub use burst::Burst;
pub use encode::{Brick, Contents, NAME_BYTES, encode};
pub use parse::{HitMap, ParseError};
pub use trace::Hit;

/// Cells along a brick's side.
pub const BRICK_CELLS: usize = 4;
