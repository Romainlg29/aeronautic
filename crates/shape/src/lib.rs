//! An aircraft's shape as its effects read it: the wing station by station, the body
//! along its length and where the engines are, in one small file.
//!
//! `aeronautic-shape-capture` writes it, and `readCapture` of `@aeronautic/core` reads
//! it on a page. Lengths are metres in the airframe's canonical frame: x aft, y up and
//! z along the span. The layout is in the
//! [design notes](https://github.com/Romainlg29/aeronautic/blob/main/docs/design/shape-capture.md).
//!
//! ```no_run
//! # fn main() -> Result<(), Box<dyn std::error::Error>> {
//! let jet = aeronautic_shape::Shape::from_bytes(&std::fs::read("jet.shape")?)?;
//!
//! println!("{} m across, {} engines", jet.dials.span_meters, jet.engines.len());
//! # Ok(())
//! # }
//! ```
#![no_std]

extern crate alloc;

mod format;
mod reader;
mod writer;

use alloc::vec::Vec;
pub use format::{MAGIC, VERSION};

/// Stations of the wing, from the centreline to the tip.
pub const WING_STATIONS: usize = 64;

/// Stations of the body, from its nose to its tail.
pub const BODY_STATIONS: usize = 64;

/// Which way the airframe faces on the model it was captured from.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Frame {
    /// The canonical frame's origin, on the model
    pub position: [f32; 3],
    pub forward: [f32; 3],
    pub up: [f32; 3],
}

impl Default for Frame {
    fn default() -> Self {
        Self { position: [0.0; 3], forward: [0.0, 0.0, -1.0], up: [0.0, 1.0, 0.0] }
    }
}

/// The straight wing and the round body that fit the aircraft best.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Dials {
    pub span_meters: f32,
    /// At the centreline, carried on through the body
    pub root_chord_meters: f32,
    pub tip_chord_meters: f32,
    pub leading_edge_sweep_radians: f32,
    /// Where the leading edge meets the centreline, aft of the origin
    pub apex_meters: f32,
    pub wing_height_meters: f32,
    pub dihedral_radians: f32,
    /// Over the chord
    pub thickness: f32,
    /// Where the wing leaves the body
    pub root_span_meters: f32,
    /// How far ahead of the origin the nose is
    pub nose_meters: f32,
    pub fuselage_length_meters: f32,
    /// Of the round body with the same largest cross-section
    pub fuselage_radius_meters: f32,
    pub fuselage_height_meters: f32,
}

/// The wing, station `k` being `k / (WING_STATIONS - 1)` of the semispan out.
#[derive(Clone, Debug, PartialEq)]
pub struct Wing {
    pub semispan_meters: f32,
    /// The leading edge, aft of the origin
    pub leading_meters: [f32; WING_STATIONS],
    pub chord_meters: [f32; WING_STATIONS],
    /// The mid-plane's height
    pub mid_meters: [f32; WING_STATIONS],
    /// Over the chord
    pub thickness: [f32; WING_STATIONS],
    /// The lift per span, over its mean across the semispan
    pub loading: [f32; WING_STATIONS],
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SecondaryKind {
    /// Ahead of the wing
    Canard,
    /// Behind it
    Tail,
}

/// A second lifting surface: where its tips are and how large it is.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Secondary {
    pub kind: SecondaryKind,
    pub semispan_meters: f32,
    pub tip_leading_meters: f32,
    pub tip_chord_meters: f32,
    pub tip_height_meters: f32,
    /// Both sides, through the body
    pub area_square_meters: f32,
}

/// The body inboard of the wing's root, station `k` being `k / (BODY_STATIONS - 1)` of
/// its length aft of the nose.
#[derive(Clone, Debug, PartialEq)]
pub struct Body {
    pub area_square_meters: [f32; BODY_STATIONS],
    pub half_width_meters: [f32; BODY_STATIONS],
    pub bottom_meters: [f32; BODY_STATIONS],
    pub top_meters: [f32; BODY_STATIONS],
}

/// Everything the file holds.
#[derive(Clone, Debug, PartialEq)]
pub struct Shape {
    pub frame: Frame,
    /// The box round everything captured
    pub min: [f32; 3],
    pub max: [f32; 3],
    /// A pixel's side when it was measured
    pub cell_meters: f32,
    /// `fingerprint` of the model's file, to tell a capture from an older model
    pub source: u32,
    pub dials: Dials,
    pub wing: Wing,
    pub secondary: Option<Secondary>,
    pub body: Body,
    /// Where each engine's exhaust leaves
    pub engines: Vec<[f32; 3]>,
}

/// Why a file cannot be read.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ReadError {
    NotAShape,
    OtherVersion(u32),
    /// Cut short, or written by something else
    Damaged,
}

impl core::fmt::Display for ReadError {
    fn fmt(&self, formatter: &mut core::fmt::Formatter<'_>) -> core::fmt::Result {
        match self {
            Self::NotAShape => write!(formatter, "not a captured shape: capture the model again"),
            Self::OtherVersion(version) => write!(
                formatter,
                "a captured shape of version {version}, this reads {VERSION}: capture the model again"
            ),
            Self::Damaged => write!(formatter, "a damaged captured shape: capture the model again"),
        }
    }
}

impl core::error::Error for ReadError {}

/// A model file's fingerprint: 32-bit FNV-1a, to notice a change, not to resist one.
pub fn fingerprint(bytes: &[u8]) -> u32 {
    bytes.iter().fold(0x811c_9dc5, |hash, byte| (hash ^ u32::from(*byte)).wrapping_mul(0x0100_0193))
}

/// Compiles the README's example with the tests.
#[cfg(doctest)]
#[doc = include_str!("../README.md")]
struct Readme;
