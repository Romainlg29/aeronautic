use crate::file::{Bytes, ReadError};
use alloc::string::String;
use alloc::vec::Vec;

/// What the wind makes noise on, for the page's `@aeronautic/engine-sound` to hear: the
/// wing's edges, the flaps, the landing gear and what is open.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Airflow {
    pub parts: Vec<AirflowPart>,
}

/// One thing that the wind sounds on.
#[derive(Clone, Debug, PartialEq)]
pub struct AirflowPart {
    pub shape: AirflowShape,
    /// The addition that it comes with, as `gear` or an open bay. `None` if it is always
    /// there
    pub with: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum AirflowShape {
    /// A wing, a tailplane or fins, of the same lean: 0 lying, π/2 upright
    Surface { area_square_meters: f32, chord_meters: f32, lean_radians: f32 },
    /// Trailing-edge flaps, and how far they go down
    Flaps { area_square_meters: f32, chord_meters: f32, throw_radians: f32 },
    /// The wheels of one leg
    Wheels { count: f32, diameter_meters: f32 },
    /// How much of a leg is out in the wind, and the diameter of its wheels
    Leg { length_meters: f32, wheel_meters: f32 },
    /// A hole in the skin: along the wind, across it and into the aircraft
    Opening { length_meters: f32, width_meters: f32, depth_meters: f32 },
}

impl AirflowShape {
    fn to_numbers(self) -> (u16, [f32; 3]) {
        match self {
            Self::Surface { area_square_meters, chord_meters, lean_radians } => {
                (0, [area_square_meters, chord_meters, lean_radians])
            }
            Self::Flaps { area_square_meters, chord_meters, throw_radians } => {
                (1, [area_square_meters, chord_meters, throw_radians])
            }
            Self::Wheels { count, diameter_meters } => (2, [count, diameter_meters, 0.0]),
            Self::Leg { length_meters, wheel_meters } => (3, [length_meters, wheel_meters, 0.0]),
            Self::Opening { length_meters, width_meters, depth_meters } => {
                (4, [length_meters, width_meters, depth_meters])
            }
        }
    }

    fn from_numbers(kind: u16, [one, two, three]: [f32; 3]) -> Option<Self> {
        // Every size is divided by somewhere, but for a lean and a throw
        let is_sound = [one, two, three].iter().all(|number| number.is_finite())
            && one > 0.0
            && two > 0.0
            && (three > 0.0 || three == 0.0 && kind != 4);

        if !is_sound {
            return None;
        }

        match kind {
            0 => Some(Self::Surface { area_square_meters: one, chord_meters: two, lean_radians: three }),
            1 => Some(Self::Flaps { area_square_meters: one, chord_meters: two, throw_radians: three }),
            2 => Some(Self::Wheels { count: one, diameter_meters: two }),
            3 => Some(Self::Leg { length_meters: one, wheel_meters: two }),
            4 => Some(Self::Opening { length_meters: one, width_meters: two, depth_meters: three }),
            _ => None,
        }
    }
}

impl Airflow {
    /// `names` are the file's additions, in their order. A part that comes with another is
    /// left out: nothing would bring it.
    pub(crate) fn write<'a>(&self, names: impl Iterator<Item = &'a str> + Clone) -> Vec<u8> {
        let mut bytes = Vec::new();

        for part in &self.parts {
            let (kind, numbers) = part.shape.to_numbers();
            let with = match &part.with {
                None => 0,
                Some(with) => match names.clone().position(|name| name == with) {
                    Some(index) => index + 1,
                    None => continue,
                },
            };

            bytes.extend(kind.to_le_bytes());
            bytes.extend((with as u16).to_le_bytes());

            for number in numbers {
                bytes.extend(number.to_le_bytes());
            }
        }

        bytes
    }

    pub(crate) fn read(mut bytes: Bytes<'_>, names: &[&str]) -> Result<Self, ReadError> {
        let mut parts = Vec::new();

        while !bytes.is_empty() {
            let kind = u16::from_le_bytes(bytes.take()?);
            let with = match bytes.count()? {
                0 => None,
                with => Some((*names.get(with - 1).ok_or(ReadError::Damaged)?).into()),
            };
            let shape = AirflowShape::from_numbers(kind, bytes.numbers()?).ok_or(ReadError::Damaged)?;

            parts.push(AirflowPart { shape, with });
        }

        Ok(Self { parts })
    }
}
