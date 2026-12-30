//! The file, little endian:
//!
//! | Bytes   | What                                                                  |
//! | ------- | --------------------------------------------------------------------- |
//! | 4       | `AVIS`                                                                |
//! | 4       | Version, 1                                                            |
//! | 2       | Entries along a square's side                                         |
//! | 1       | Squares: 1 for a symmetric aircraft, 2 for left and then right        |
//! | 1       | Bands, always 1                                                       |
//! | 1       | States                                                                |
//! | 3       | 0                                                                     |
//! | 16      | The band, `VISIBLE`, and its least and greatest micrometres           |
//! | 24 each | States: a name                                                        |
//! | 10 each | Entries, by state, square, row and column: the outline, what light it |
//! |         | sends back, and eight signed bytes, how that changes with where the   |
//! |         | light comes from                                                      |
//!
//! The header and the square of directions are those of `.rcs` and `.infrared` files.
use crate::{COEFFICIENTS, Light, Look, place};
use aeronautic_signature::SQUARE_METERS;
use std::fmt;

pub(crate) const MAGIC: [u8; 4] = *b"AVIS";
pub(crate) const VERSION: u32 = 1;
pub(crate) const HEADER_BYTES: usize = 16;
pub(crate) const BAND_BYTES: usize = 16;
pub(crate) const BAND_NAME_BYTES: usize = 8;
pub(crate) const STATE_BYTES: usize = 24;
pub(crate) const ENTRY_BYTES: usize = COEFFICIENTS + 1;
pub(crate) const BAND: (&str, f32, f32) = ("VISIBLE", 0.38, 0.78);

/// Why bytes are not a file that this version reads.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ParseError {
    NotVisualSignature,
    /// Of another version: capture it anew, or update this crate
    Version(u32),
    /// Shorter or longer than it says
    Length,
}

impl fmt::Display for ParseError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotVisualSignature => formatter.write_str("not a .visual file"),
            Self::Version(version) => {
                write!(
                    formatter,
                    "a .visual file of version {version}, and this reads {VERSION}: capture it anew"
                )
            }
            Self::Length => formatter.write_str("the .visual file is cut short"),
        }
    }
}

impl std::error::Error for ParseError {}

/// A `.visual` file, read where it lies.
#[derive(Clone, Copy, Debug)]
pub struct VisualSignature<'a> {
    side: usize,
    squares: usize,
    states: &'a [u8],
    entries: &'a [u8],
}

impl<'a> VisualSignature<'a> {
    pub fn parse(bytes: &'a [u8]) -> Result<Self, ParseError> {
        let (header, rest) = bytes.split_at_checked(HEADER_BYTES).ok_or(ParseError::NotVisualSignature)?;

        if header[..4] != MAGIC {
            return Err(ParseError::NotVisualSignature);
        }
        let version = u32::from_le_bytes([header[4], header[5], header[6], header[7]]);

        if version != VERSION {
            return Err(ParseError::Version(version));
        }
        let side = usize::from(u16::from_le_bytes([header[8], header[9]]));
        let [squares, bands, states] = [header[10], header[11], header[12]].map(usize::from);
        let (_, rest) = rest.split_at_checked(BAND_BYTES).ok_or(ParseError::Length)?;
        let (states, entries) = rest.split_at_checked(states * STATE_BYTES).ok_or(ParseError::Length)?;
        let file = Self { side, squares, states, entries };
        let expected = file.state_count() * squares * side * side * ENTRY_BYTES;
        let is_whole = side >= 2 && (1..=2).contains(&squares) && bands == 1 && entries.len() == expected;

        if is_whole { Ok(file) } else { Err(ParseError::Length) }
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

    /// The names of the aircraft's states, as `clean` or `gear down`.
    pub fn states(&self) -> impl Iterator<Item = &'a str> + use<'a> {
        self.states.chunks(STATE_BYTES).map(|name| {
            let end = name.iter().position(|byte| *byte == 0).unwrap_or(name.len());

            std::str::from_utf8(&name[..end]).unwrap_or_default()
        })
    }

    /// The number of a state, for `look`. Ask once and keep it.
    pub fn state(&self, name: &str) -> Option<usize> {
        self.states().position(|state| state == name)
    }

    /// How it looks from `toward` it, in the aircraft's own frame: x aft, y up, z along the
    /// left wing (`from_gltf` turns a glTF's into it). Of any length but zero.
    ///
    /// # Panics
    /// When there is no such state.
    #[inline]
    pub fn look(&self, state: usize, toward: [f32; 3], light: &Light) -> Look {
        assert!(state < self.state_count(), "no state {state}");

        let is_right = toward[2] < 0.0;
        let square = usize::from(is_right && !self.is_symmetric());
        let mirror = if is_right && self.is_symmetric() { -1.0 } else { 1.0 };
        let first = (state * self.squares + square) * self.side * self.side;
        let [u, v] = place(toward);
        let (column, right) = self.between(u);
        let (row, below) = self.between(v);
        let at = first + row * self.side + column;
        let weights =
            [(1.0 - right) * (1.0 - below), right * (1.0 - below), (1.0 - right) * below, right * below];
        let mut square_meters = 0.0;
        let mut returned = 0.0;

        for (entry, weight) in [at, at + 1, at + self.side, at + self.side + 1].into_iter().zip(weights) {
            let entry = &self.entries[entry * ENTRY_BYTES..][..ENTRY_BYTES];
            let weight = f64::from(weight);

            square_meters += weight * f64::from(SQUARE_METERS[usize::from(entry[0])]);
            returned +=
                weight * f64::from(SQUARE_METERS[usize::from(entry[1])]) * nits(&entry[2..], light, mirror);
        }

        Look {
            square_meters,
            candelas: returned - square_meters * light.background_nits,
            background_nits: light.background_nits,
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

/// How bright what sends all light back would be here. Never below 0, as few shapes of
/// light make of a sun that is behind it. `mirror` is -1 for the right side of an aircraft
/// whose left is in the file: the light then comes from the other side.
#[inline]
fn nits(shares: &[u8], light: &Light, mirror: f64) -> f64 {
    let part = |shape: usize| f64::from(shares[shape - 1].cast_signed()) * light.coefficients[shape];
    let even = part(1) + part(2) + part(4) + part(7) + part(8);
    let odd = part(3) + part(5) + part(6);

    (light.coefficients[0] + (even + mirror * odd) / 127.0).max(0.0)
}
