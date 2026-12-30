//! The file, little endian:
//!
//! | Bytes      | What                                                               |
//! | ---------- | ------------------------------------------------------------------ |
//! | 4          | `AIRS`                                                             |
//! | 4          | Version, 1                                                         |
//! | 2          | Entries along a square's side                                      |
//! | 1          | Squares: 1 for a symmetric aircraft, 2 for left and then right     |
//! | 1          | Bands                                                              |
//! | 1          | States                                                             |
//! | 3          | 0                                                                  |
//! | 16 each    | Bands: a name of 8 bytes, then the least and greatest micrometres  |
//! | 24 each    | States: a name                                                     |
//! | 2,052 each | Bands: a blackbody's W/(m² sr) every 8 K from 0 to 4,096 K         |
//! | 4 each     | Entries, by state, band, square, row and column: skin, engine, dry |
//! |            | plume and reheat plume                                             |
//!
//! The square of directions is that of `aeronautic-radar-cross-section`.
use crate::{Areas, Heat, Look, place};
use aeronautic_signature::SQUARE_METERS;
use std::fmt;

pub(crate) const MAGIC: [u8; 4] = *b"AIRS";
pub(crate) const VERSION: u32 = 1;
pub(crate) const HEADER_BYTES: usize = 16;
pub(crate) const BAND_BYTES: usize = 16;
pub(crate) const BAND_NAME_BYTES: usize = 8;
pub(crate) const STATE_BYTES: usize = 24;
pub(crate) const ENTRY_BYTES: usize = 4;

/// How many temperatures a band has the radiance of, from 0 K on.
pub const RADIANCES: usize = 513;
/// How far apart they are.
pub const STEP_KELVIN: f32 = 8.0;
const RADIANCE_BYTES: usize = RADIANCES * 4;

/// Why bytes are not a file that this version reads.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ParseError {
    NotInfraredSignature,
    /// Of another version: capture it anew, or update this crate
    Version(u32),
    /// Shorter or longer than it says
    Length,
}

impl fmt::Display for ParseError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotInfraredSignature => formatter.write_str("not a .infrared file"),
            Self::Version(version) => {
                write!(
                    formatter,
                    "a .infrared file of version {version}, and this reads {VERSION}: capture it anew"
                )
            }
            Self::Length => formatter.write_str("the .infrared file is cut short"),
        }
    }
}

impl std::error::Error for ParseError {}

/// The wavelengths that a seeker of one kind sees.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Band<'a> {
    pub name: &'a str,
    pub least_micrometers: f32,
    pub greatest_micrometers: f32,
}

/// A `.infrared` file, read where it lies.
#[derive(Clone, Copy, Debug)]
pub struct InfraredSignature<'a> {
    side: usize,
    squares: usize,
    bands: &'a [u8],
    states: &'a [u8],
    radiances: &'a [u8],
    entries: &'a [u8],
}

impl<'a> InfraredSignature<'a> {
    pub fn parse(bytes: &'a [u8]) -> Result<Self, ParseError> {
        let (header, rest) = bytes.split_at_checked(HEADER_BYTES).ok_or(ParseError::NotInfraredSignature)?;

        if header[..4] != MAGIC {
            return Err(ParseError::NotInfraredSignature);
        }
        let version = u32::from_le_bytes([header[4], header[5], header[6], header[7]]);

        if version != VERSION {
            return Err(ParseError::Version(version));
        }
        let side = usize::from(u16::from_le_bytes([header[8], header[9]]));
        let [squares, band_count, states] = [header[10], header[11], header[12]].map(usize::from);
        let cut = |bytes: &'a [u8], at: usize| bytes.split_at_checked(at).ok_or(ParseError::Length);
        let (bands, rest) = cut(rest, band_count * BAND_BYTES)?;
        let (states, rest) = cut(rest, states * STATE_BYTES)?;
        let (radiances, entries) = cut(rest, band_count * RADIANCE_BYTES)?;
        let file = Self { side, squares, bands, states, radiances, entries };
        let is_whole = side >= 2 && (1..=2).contains(&squares) && entries.len() == file.expected_bytes();

        if is_whole { Ok(file) } else { Err(ParseError::Length) }
    }

    fn expected_bytes(&self) -> usize {
        self.state_count() * self.band_count() * self.squares * self.side * self.side * ENTRY_BYTES
    }

    pub fn band_count(&self) -> usize {
        self.bands.len() / BAND_BYTES
    }

    pub fn state_count(&self) -> usize {
        self.states.len() / STATE_BYTES
    }

    /// Entries along each side of a square of directions.
    pub fn side(&self) -> usize {
        self.side
    }

    /// Whether its right side is taken to be as its left.
    pub fn is_symmetric(&self) -> bool {
        self.squares == 1
    }

    pub fn bands(&self) -> impl Iterator<Item = Band<'a>> + use<'a> {
        self.bands.chunks(BAND_BYTES).map(|band| Band {
            name: name(&band[..BAND_NAME_BYTES]),
            least_micrometers: number(band, BAND_NAME_BYTES),
            greatest_micrometers: number(band, BAND_NAME_BYTES + 4),
        })
    }

    /// The names of the aircraft's states, as `clean` or `bay open`.
    pub fn states(&self) -> impl Iterator<Item = &'a str> + use<'a> {
        self.states.chunks(STATE_BYTES).map(name)
    }

    /// The number of a band, for `look`. Ask once and keep it.
    pub fn band(&self, name: &str) -> Option<usize> {
        self.bands().position(|band| band.name == name)
    }

    /// The number of a state, for `look`. Ask once and keep it.
    pub fn state(&self, name: &str) -> Option<usize> {
        self.states().position(|state| state == name)
    }

    /// A blackbody's radiance in a band, W/(m² sr), up to 4,096 K. A decoy flare shines
    /// its emissivity times this times its flame's area.
    ///
    /// # Panics
    /// When there is no such band.
    #[inline]
    pub fn radiance(&self, band: usize, kelvin: f32) -> f32 {
        let table = &self.radiances[band * RADIANCE_BYTES..][..RADIANCE_BYTES];
        let steps = (kelvin / STEP_KELVIN).clamp(0.0, (RADIANCES - 1) as f32);
        let before = (steps as usize).min(RADIANCES - 2);
        let [low, high] = [before, before + 1].map(|at| number(table, at * 4));

        low + (high - low) * (steps - before as f32)
    }

    /// How large each part of the aircraft is from one side: see `look` for the rest.
    ///
    /// # Panics
    /// When there is no such state or band.
    #[inline]
    pub fn areas(&self, state: usize, band: usize, toward: [f32; 3]) -> Areas {
        assert!(state < self.state_count() && band < self.band_count(), "no state {state} or band {band}");

        let square = usize::from(toward[2] < 0.0 && !self.is_symmetric());
        let first = ((state * self.band_count() + band) * self.squares + square) * self.side * self.side;
        let [u, v] = place(toward);
        let (column, right) = self.between(u);
        let (row, below) = self.between(v);
        let at = first + row * self.side + column;
        let weights =
            [(1.0 - right) * (1.0 - below), right * (1.0 - below), (1.0 - right) * below, right * below];
        let mut areas = Areas::default();

        for (entry, weight) in [at, at + 1, at + self.side, at + self.side + 1].into_iter().zip(weights) {
            let entry = &self.entries[entry * ENTRY_BYTES..][..ENTRY_BYTES];

            areas.skin += weight * SQUARE_METERS[usize::from(entry[0])];
            areas.engine += weight * SQUARE_METERS[usize::from(entry[1])];
            areas.dry_plume += weight * SQUARE_METERS[usize::from(entry[2])];
            areas.reheat_plume += weight * SQUARE_METERS[usize::from(entry[3])];
        }

        areas
    }

    /// How brightly it shines `toward` a seeker in the aircraft's own frame: x aft, y up,
    /// z along the left wing (`from_gltf` turns a glTF's into it). Of any length but zero.
    ///
    /// # Panics
    /// When there is no such state or band.
    #[inline]
    pub fn look(&self, state: usize, band: usize, toward: [f32; 3], heat: &Heat) -> Look {
        let areas = self.areas(state, band, toward);
        let behind = self.radiance(band, heat.background_kelvin);
        let skin = areas.skin * (self.radiance(band, heat.skin_kelvin) - behind).max(0.0);
        let engine = areas.engine * (self.radiance(band, heat.engine_kelvin) - behind).max(0.0);
        let gas = areas.dry_plume + (areas.reheat_plume - areas.dry_plume) * heat.reheat;
        let plume = gas * heat.pressure_ratio * self.radiance(band, heat.exhaust_kelvin);

        Look {
            watts_per_steradian: skin + engine + plume,
            skin_watts_per_steradian: skin,
            engine_watts_per_steradian: engine,
            plume_watts_per_steradian: plume,
        }
    }

    /// The entry before a place from -1 to 1, and how far it is on to the next.
    fn between(&self, place: f32) -> (usize, f32) {
        let steps = (self.side - 1) as f32;
        let at = ((place + 1.0) * 0.5 * steps).clamp(0.0, steps);
        let before = (at as usize).min(self.side - 2);

        (before, at - before as f32)
    }
}

fn number(bytes: &[u8], at: usize) -> f32 {
    f32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]])
}

fn name(bytes: &[u8]) -> &str {
    let end = bytes.iter().position(|byte| *byte == 0).unwrap_or(bytes.len());

    std::str::from_utf8(&bytes[..end]).unwrap_or_default()
}
