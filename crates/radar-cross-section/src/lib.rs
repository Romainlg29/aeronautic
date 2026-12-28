//! How large an aircraft looks to a radar, from any side.
//!
//! A `.rcs` file is written by `aeronautic-radar-capture` and read here where it lies:
//! nothing is unpacked, copied or allocated. A lookup only adds, multiplies, divides
//! and compares, so a server and a page as WebAssembly get the same bits.
//!
//! ```no_run
//! use aeronautic_radar_cross_section::{RadarCrossSection, from_gltf};
//!
//! # let bytes: &[u8] = &[];
//! // In an app: static JET: &[u8] = include_bytes!("jet.rcs");
//! let jet = RadarCrossSection::parse(bytes)?;
//! let (state, band) = (jet.state("clean").unwrap(), jet.band("X").unwrap());
//!
//! // From the jet to the radar, in the jet's own frame, of any length
//! let look = jet.look(state, band, from_gltf([0.0, 0.0, -1.0]));
//!
//! // A radar that finds 1 m² at 20 km finds this jet at:
//! let meters = look.detection_range_meters(20_000.0, 1.0);
//! # Ok::<(), aeronautic_radar_cross_section::ParseError>(())
//! ```
#![forbid(unsafe_code)]

mod encode;
mod levels;
mod map;
mod parse;

pub use encode::{Contents, encode};
pub use map::{direction, place};
pub use parse::{Band, ParseError, RadarCrossSection};

/// What a radar gets back from one side of an aircraft.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Look {
    /// The mean over the band, over both polarizations and over the degree or so that
    /// one entry of the file stands for
    pub square_meters: f32,
    /// How much it flickers as the aircraft turns by fractions of a degree: the
    /// variance over the square of the mean. 0 is steady, 1 is that of many scatterers
    /// alike (Swerling 1), and more is a flash
    pub fluctuation: f32,
}

impl Look {
    /// How far a radar finds it, that finds `reference_square_meters` at
    /// `reference_meters`: the range goes with the fourth root.
    pub fn detection_range_meters(self, reference_meters: f32, reference_square_meters: f32) -> f32 {
        reference_meters * (self.square_meters / reference_square_meters).sqrt().sqrt()
    }

    /// One pulse, or one scan, of a flickering target, in square metres. Pass a new
    /// number of a standard normal distribution for each, and the mean over many is
    /// `square_meters`. It is a gamma distribution, by Wilson and Hilferty's cube.
    pub fn flicker(self, standard_normal: f32) -> f32 {
        let ninth = self.fluctuation / 9.0;
        let root = (1.0 - ninth + standard_normal * ninth.sqrt()).max(0.0);

        self.square_meters * root * root * root
    }
}

/// Turns a direction in the frame of a glTF aircraft, whose nose points to -z, into the
/// file's: x aft, y up, z along the left wing.
pub fn from_gltf([x, y, z]: [f32; 3]) -> [f32; 3] {
    [z, y, -x]
}
