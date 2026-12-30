//! The file, little endian:
//!
//! | Bytes    | What                                                             |
//! | -------- | ---------------------------------------------------------------- |
//! | 4        | `ABLD`                                                           |
//! | 4        | Version, 1                                                       |
//! | 2        | Entries along a square's side                                    |
//! | 1        | Squares, 2: left and then right                                  |
//! | 1        | Sensors                                                          |
//! | 1        | States                                                           |
//! | 3        | 0                                                                |
//! | 16 each  | Sensors: a name                                                  |
//! | 24 each  | States: a name                                                   |
//! | 12 each  | Sensors: where each is, in metres aft, up and left               |
//! | ½ each   | Entries, by state, sensor, square, row and column, the lower     |
//! |          | half of a byte first: how much is clear, from 0 to 15            |
use crate::{CLEAR, place};
use std::fmt;

pub(crate) const MAGIC: [u8; 4] = *b"ABLD";
pub(crate) const VERSION: u32 = 1;
pub(crate) const HEADER_BYTES: usize = 16;
pub(crate) const SENSOR_BYTES: usize = 16;
pub(crate) const STATE_BYTES: usize = 24;
pub(crate) const PLACE_BYTES: usize = 12;
pub(crate) const SQUARES: usize = 2;

/// Why bytes are not a file that this version reads.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ParseError {
    NotBlindSpots,
    /// Of another version: capture it anew, or update this crate
    Version(u32),
    /// Shorter or longer than it says
    Length,
}

impl fmt::Display for ParseError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotBlindSpots => formatter.write_str("not a .blind file"),
            Self::Version(version) => {
                write!(
                    formatter,
                    "a .blind file of version {version}, and this reads {VERSION}: capture it anew"
                )
            }
            Self::Length => formatter.write_str("the .blind file is cut short"),
        }
    }
}

impl std::error::Error for ParseError {}

/// Who looks: the pilot, or a sensor.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Sensor<'a> {
    pub name: &'a str,
    /// Where it looks from, in metres aft, up and left of the model's origin. The middle of
    /// a sensor with several apertures
    pub place_meters: [f32; 3],
}

/// A `.blind` file, read where it lies.
#[derive(Clone, Copy, Debug)]
pub struct BlindSpots<'a> {
    side: usize,
    sensors: &'a [u8],
    states: &'a [u8],
    places: &'a [u8],
    entries: &'a [u8],
}

impl<'a> BlindSpots<'a> {
    pub fn parse(bytes: &'a [u8]) -> Result<Self, ParseError> {
        let (header, rest) = bytes.split_at_checked(HEADER_BYTES).ok_or(ParseError::NotBlindSpots)?;

        if header[..4] != MAGIC {
            return Err(ParseError::NotBlindSpots);
        }
        let version = u32::from_le_bytes([header[4], header[5], header[6], header[7]]);

        if version != VERSION {
            return Err(ParseError::Version(version));
        }
        let side = usize::from(u16::from_le_bytes([header[8], header[9]]));
        let [squares, sensors, states] = [header[10], header[11], header[12]].map(usize::from);
        let (names, rest) = rest.split_at_checked(sensors * SENSOR_BYTES).ok_or(ParseError::Length)?;
        let (states, rest) = rest.split_at_checked(states * STATE_BYTES).ok_or(ParseError::Length)?;
        let (places, entries) = rest.split_at_checked(sensors * PLACE_BYTES).ok_or(ParseError::Length)?;
        let file = Self { side, sensors: names, states, places, entries };
        // Two squares are always an even number of entries
        let expected = file.state_count() * file.sensor_count() * side * side;
        let is_whole = side >= 2 && squares == SQUARES && entries.len() == expected;

        if is_whole { Ok(file) } else { Err(ParseError::Length) }
    }

    pub fn sensor_count(&self) -> usize {
        self.sensors.len() / SENSOR_BYTES
    }

    pub fn state_count(&self) -> usize {
        self.states.len() / STATE_BYTES
    }

    /// Entries along each side of a square of directions.
    pub fn side(&self) -> usize {
        self.side
    }

    pub fn sensors(&self) -> impl Iterator<Item = Sensor<'a>> + use<'a> {
        self.sensors.chunks(SENSOR_BYTES).zip(self.places.chunks(PLACE_BYTES)).map(|(sensor, place)| {
            let meters =
                |at: usize| f32::from_le_bytes([place[at], place[at + 1], place[at + 2], place[at + 3]]);

            Sensor { name: name(sensor), place_meters: [meters(0), meters(4), meters(8)] }
        })
    }

    /// The names of the aircraft's states, as `clean` or `gear down`.
    pub fn states(&self) -> impl Iterator<Item = &'a str> + use<'a> {
        self.states.chunks(STATE_BYTES).map(name)
    }

    /// The number of a sensor, for `sees`. Ask once and keep it.
    pub fn sensor(&self, name: &str) -> Option<usize> {
        self.sensors().position(|sensor| sensor.name == name)
    }

    /// The number of a state, for `sees`. Ask once and keep it.
    pub fn state(&self, name: &str) -> Option<usize> {
        self.states().position(|state| state == name)
    }

    /// Whether a sensor sees what lies `toward` the aircraft's own frame: x aft, y up, z
    /// along the left wing (`from_gltf` turns a glTF's into it). Of any length but zero.
    /// Not when the airframe is in the way, nor outside the sensor's field of view.
    ///
    /// For something as near as a few aircraft's lengths, pass the way from the sensor's
    /// `place_meters` and not from the aircraft's origin.
    ///
    /// # Panics
    /// When there is no such state or sensor.
    #[inline]
    pub fn sees(&self, state: usize, sensor: usize, toward: [f32; 3]) -> bool {
        self.clear_fraction(state, sensor, toward) >= 0.5
    }

    /// How much of about a degree around a direction is clear, from 0 to 1: between them
    /// only along an edge, and past a part as thin as a canopy's frame.
    ///
    /// # Panics
    /// When there is no such state or sensor.
    #[inline]
    pub fn clear_fraction(&self, state: usize, sensor: usize, toward: [f32; 3]) -> f32 {
        assert!(
            state < self.state_count() && sensor < self.sensor_count(),
            "no state {state} or sensor {sensor}"
        );

        let square = usize::from(toward[2] < 0.0);
        let first = ((state * self.sensor_count() + sensor) * SQUARES + square) * self.side * self.side;
        let [u, v] = place(toward);
        let (column, right) = self.between(u);
        let (row, below) = self.between(v);
        let at = first + row * self.side + column;
        let weights =
            [(1.0 - right) * (1.0 - below), right * (1.0 - below), (1.0 - right) * below, right * below];
        let mut clear = 0.0;

        for (entry, weight) in [at, at + 1, at + self.side, at + self.side + 1].into_iter().zip(weights) {
            let level = self.entries[entry / 2] >> (entry % 2 * 4) & CLEAR;

            clear += weight * f32::from(level);
        }

        clear / f32::from(CLEAR)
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
