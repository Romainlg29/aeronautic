//! How far away the eye can see an aircraft, from any side and in any light.
//!
//! A `.visual` file is written by `aeronautic-visual-capture` and read here where it lies:
//! nothing is unpacked, copied or allocated. It holds how large the aircraft is and how it
//! sends light back, and not how bright it is, so one file serves noon, dusk and night. A
//! lookup only adds, multiplies, divides, compares and takes square roots, so a server and
//! a page get the same bits.
//!
//! ```no_run
//! use aeronautic_visual_signature::{Eye, Surroundings, VisualSignature, from_gltf};
//!
//! # let bytes: &[u8] = &[];
//! // In an app: static JET: &[u8] = include_bytes!("jet.visual");
//! let jet = VisualSignature::parse(bytes)?;
//! let state = jet.state("clean").unwrap();
//!
//! // Where the sun and the zenith are in the jet's own frame, of any length
//! let light = Surroundings {
//!     to_sun: from_gltf([0.3, 1.0, 0.2]),
//!     ..Surroundings::default()
//! }
//! .light();
//!
//! // From the jet to the eye, in the jet's own frame, of any length
//! let look = jet.look(state, from_gltf([0.0, 0.0, -1.0]), &light);
//!
//! // How far away someone who looks straight at it still sees it
//! let eye = Eye { visibility_meters: 30_000.0, ..Eye::default() };
//! let meters = look.detection_range_meters(&eye);
//!
//! // And how likely someone who scans the sky finds it in this second, from 4 km
//! let likely = 1.0 - (-look.search_rate(&eye, 4_000.0)).exp();
//! # Ok::<(), aeronautic_visual_signature::ParseError>(())
//! ```
#![forbid(unsafe_code)]

mod encode;
mod eye;
mod light;
mod parse;

pub use aeronautic_signature::{direction, from_gltf, place};
pub use encode::{Contents, encode};
pub use eye::{Eye, Look};
pub use light::{COEFFICIENTS, Light, Surroundings, shapes};
pub use parse::{ParseError, VisualSignature};

/// What an aircraft shows to one side.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Shown {
    /// Its outline
    pub square_meters: f32,
    /// How large a white, matt plate would send as much light back, by the shape of the
    /// light: the first is under a sky that is as bright all round. See `shapes`
    pub returned: [f32; COEFFICIENTS],
}

impl Shown {
    /// What the other side of a symmetric aircraft shows: the shapes that change with `z`
    /// change their sign.
    pub fn mirrored(mut self) -> Self {
        for shape in [3, 5, 6] {
            self.returned[shape] = -self.returned[shape];
        }

        self
    }
}
