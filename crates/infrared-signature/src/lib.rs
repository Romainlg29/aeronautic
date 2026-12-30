//! How brightly an aircraft shines in the infrared, from any side.
//!
//! A `.infrared` file is written by `aeronautic-infrared-capture` and read here where it
//! lies: nothing is unpacked, copied or allocated. It holds areas and not brightness, so
//! one file serves any throttle, speed and altitude. A lookup only adds, multiplies,
//! divides and compares, so a server and a page get the same bits.
//!
//! ```no_run
//! use aeronautic_infrared_signature::{Engine, Flying, InfraredSignature, from_gltf};
//!
//! # let bytes: &[u8] = &[];
//! // In an app: static JET: &[u8] = include_bytes!("jet.infrared");
//! let jet = InfraredSignature::parse(bytes)?;
//! let (state, band) = (jet.state("clean").unwrap(), jet.band("MWIR").unwrap());
//!
//! // Full reheat at Mach 0.9 and 5 km
//! let flying = Flying { mach: 0.9, air_kelvin: 255.7, pressure_ratio: 0.533, throttle: 1.1 };
//! let heat = flying.heat(&Engine::default());
//!
//! // From the jet to the seeker, in the jet's own frame, of any length
//! let look = jet.look(state, band, from_gltf([0.0, 0.0, 1.0]), &heat);
//!
//! // A seeker that finds 100 W/sr at 5 km finds this jet at:
//! let meters = look.detection_range_meters(5_000.0, 100.0);
//! # Ok::<(), aeronautic_infrared_signature::ParseError>(())
//! ```
#![forbid(unsafe_code)]

mod encode;
mod heat;
mod levels;
mod parse;

pub use aeronautic_signature::{direction, from_gltf, place};
pub use encode::{Contents, encode};
pub use heat::{Engine, Flying, Heat};
pub use parse::{Band, InfraredSignature, ParseError, RADIANCES, STEP_KELVIN};

/// What shines toward one side of an aircraft, in square metres: how large a blackbody
/// as hot as each part would shine as brightly.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Areas {
    /// The airframe's skin
    pub skin: f32,
    /// The engines' insides, through the nozzles
    pub engine: f32,
    /// The exhaust on dry thrust, in sea level's air
    pub dry_plume: f32,
    /// The exhaust at full reheat, in sea level's air
    pub reheat_plume: f32,
}

/// How brightly an aircraft shines toward one side, in watts per steradian of one band,
/// before the air between has taken its part.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Look {
    /// All of it
    pub watts_per_steradian: f32,
    /// Of it the skin's, over what is behind the aircraft
    pub skin_watts_per_steradian: f32,
    /// Of it what is seen up the nozzles
    pub engine_watts_per_steradian: f32,
    /// Of it the exhaust's
    pub plume_watts_per_steradian: f32,
}

impl Look {
    /// How far a seeker finds it, that finds `reference_watts_per_steradian` at
    /// `reference_meters`: the range goes with the square root, in clear air.
    pub fn detection_range_meters(self, reference_meters: f32, reference_watts_per_steradian: f32) -> f32 {
        reference_meters * (self.watts_per_steradian / reference_watts_per_steradian).sqrt()
    }
}

/// Compiles the README's example with the tests.
#[cfg(doctest)]
#[doc = include_str!("../README.md")]
struct Readme;
