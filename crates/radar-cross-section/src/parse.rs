//! The file, little endian:
//!
//! | Bytes    | What                                                             |
//! | -------- | ---------------------------------------------------------------- |
//! | 4        | `ARCS`                                                           |
//! | 4        | Version, 1                                                       |
//! | 2        | Entries along a square's side                                    |
//! | 1        | Squares: 1 for a symmetric aircraft, 2 for left and then right   |
//! | 1        | Bands                                                            |
//! | 1        | States                                                           |
//! | 3        | 0                                                                |
//! | 16 each  | Bands: a name of 8 bytes, then the least and greatest gigahertz  |
//! | 24 each  | States: a name                                                   |
//! | 2 each   | Entries, by state, band, square, row and column: mean, flicker   |
use crate::levels::{FLUCTUATION_STEPS, SQUARE_METERS};
use crate::{Look, map};
use std::fmt;

pub(crate) const MAGIC: [u8; 4] = *b"ARCS";
pub(crate) const VERSION: u32 = 1;
pub(crate) const HEADER_BYTES: usize = 16;
pub(crate) const BAND_BYTES: usize = 16;
pub(crate) const BAND_NAME_BYTES: usize = 8;
pub(crate) const STATE_BYTES: usize = 24;
pub(crate) const ENTRY_BYTES: usize = 2;

/// Why bytes are not a file that this version reads.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ParseError {
    NotRadarCrossSection,
    /// Of another version: capture it anew, or update this crate
    Version(u32),
    /// Shorter or longer than it says
    Length,
}

impl fmt::Display for ParseError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotRadarCrossSection => formatter.write_str("not a .rcs file"),
            Self::Version(version) => {
                write!(
                    formatter,
                    "a .rcs file of version {version}, and this reads {VERSION}: capture it anew"
                )
            }
            Self::Length => formatter.write_str("the .rcs file is cut short"),
        }
    }
}

impl std::error::Error for ParseError {}

/// The frequencies that a radar of one kind works at.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Band<'a> {
    pub name: &'a str,
    pub least_gigahertz: f32,
    pub greatest_gigahertz: f32,
}

/// A `.rcs` file, read where it lies.
#[derive(Clone, Copy, Debug)]
pub struct RadarCrossSection<'a> {
    side: usize,
    squares: usize,
    bands: &'a [u8],
    states: &'a [u8],
    entries: &'a [u8],
}

impl<'a> RadarCrossSection<'a> {
    pub fn parse(bytes: &'a [u8]) -> Result<Self, ParseError> {
        let (header, rest) = bytes.split_at_checked(HEADER_BYTES).ok_or(ParseError::NotRadarCrossSection)?;

        if header[..4] != MAGIC {
            return Err(ParseError::NotRadarCrossSection);
        }
        let version = u32::from_le_bytes([header[4], header[5], header[6], header[7]]);

        if version != VERSION {
            return Err(ParseError::Version(version));
        }
        let side = usize::from(u16::from_le_bytes([header[8], header[9]]));
        let [squares, bands, states] = [header[10], header[11], header[12]].map(usize::from);
        let (bands, rest) = rest.split_at_checked(bands * BAND_BYTES).ok_or(ParseError::Length)?;
        let (states, entries) = rest.split_at_checked(states * STATE_BYTES).ok_or(ParseError::Length)?;
        let file = Self { side, squares, bands, states, entries };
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
        self.bands.chunks(BAND_BYTES).map(|band| {
            let gigahertz =
                |at: usize| f32::from_le_bytes([band[at], band[at + 1], band[at + 2], band[at + 3]]);

            Band {
                name: name(&band[..BAND_NAME_BYTES]),
                least_gigahertz: gigahertz(BAND_NAME_BYTES),
                greatest_gigahertz: gigahertz(BAND_NAME_BYTES + 4),
            }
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

    /// What a radar gets back that lies `toward` the aircraft's own frame: x aft, y up,
    /// z along the left wing (`from_gltf` turns a glTF's into it). Of any length but
    /// zero.
    ///
    /// # Panics
    /// When there is no such state or band.
    #[inline]
    pub fn look(&self, state: usize, band: usize, toward: [f32; 3]) -> Look {
        assert!(state < self.state_count() && band < self.band_count(), "no state {state} or band {band}");

        let square = usize::from(toward[2] < 0.0 && !self.is_symmetric());
        let first = ((state * self.band_count() + band) * self.squares + square) * self.side * self.side;
        let [u, v] = map::place(toward);
        let (column, right) = self.between(u);
        let (row, below) = self.between(v);
        let at = first + row * self.side + column;
        let weights =
            [(1.0 - right) * (1.0 - below), right * (1.0 - below), (1.0 - right) * below, right * below];
        let mut look = Look { square_meters: 0.0, fluctuation: 0.0 };

        for (entry, weight) in [at, at + 1, at + self.side, at + self.side + 1].into_iter().zip(weights) {
            let entry = &self.entries[entry * ENTRY_BYTES..][..ENTRY_BYTES];

            look.square_meters += weight * SQUARE_METERS[usize::from(entry[0])];
            look.fluctuation += weight * f32::from(entry[1]) / FLUCTUATION_STEPS;
        }

        look
    }

    /// The entry before a place from -1 to 1, and how far it is on to the next.
    fn between(&self, place: f32) -> (usize, f32) {
        let steps = (self.side - 1) as f32;
        let at = ((place + 1.0) * 0.5 * steps).clamp(0.0, steps);
        let before = (at as usize).min(self.side - 2);

        (before, at - before as f32)
    }
}

fn name(bytes: &[u8]) -> &str {
    let end = bytes.iter().position(|byte| *byte == 0).unwrap_or(bytes.len());

    std::str::from_utf8(&bytes[..end]).unwrap_or_default()
}
