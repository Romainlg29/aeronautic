use crate::file::{Bytes, ReadError};
use alloc::vec::Vec;

/// How finely a number is told, over the greatest of its curve.
const STEPS: f32 = 32767.0;

/// What an aircraft's sonic boom is worked out from: how its volume and its lift are spread
/// along it, as sound that leaves for one side of it adds them up. The page's
/// `@aeronautic/engine-sound` hears it.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Boom {
    /// Growing
    pub machs: Vec<f32>,
    /// Which way round the aircraft the sound leaves: 0 straight down, π straight up.
    /// Both sides are alike. Growing
    pub directions_radians: Vec<f32>,
    /// Every direction of a Mach number, then the next's
    pub cuts: Vec<Cut>,
}

/// An aircraft cut along the Mach cones that reach one side of it. Both curves have as
/// many places, evenly from the first of it that is heard to the last.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Cut {
    pub length_meters: f32,
    pub areas_square_meters: Vec<f32>,
    /// How much of the lift is ahead of each place, 1 being all
    pub lift_shares: Vec<f32>,
}

/// The greatest of a curve, and each place as a share of it.
fn write_curve(bytes: &mut Vec<u8>, curve: &[f32]) {
    let scale = curve.iter().fold(0.0, |most: f32, &value| most.max(value).max(-value));

    bytes.extend(scale.to_le_bytes());

    for value in curve {
        let steps = if scale > 0.0 { value / scale * STEPS } else { 0.0 };
        // To the nearest, without `round`, which needs `std`
        let nearest = if steps < 0.0 { steps - 0.5 } else { steps + 0.5 } as i16;

        bytes.extend(nearest.to_le_bytes());
    }
}

fn read_curve(bytes: &mut Bytes<'_>, places: usize) -> Result<Vec<f32>, ReadError> {
    let scale = bytes.number()? / STEPS;
    let (shares, _) = bytes.slice(places * 2)?.as_chunks();

    Ok(shares.iter().map(|&share| f32::from(i16::from_le_bytes(share)) * scale).collect())
}

impl Boom {
    /// # Panics
    ///
    /// If the cuts are not one for each direction of each Mach number, all as fine.
    pub(crate) fn write(&self) -> Vec<u8> {
        let places = self.cuts.first().map_or(0, |cut| cut.areas_square_meters.len());
        let mut bytes = Vec::new();

        assert!(self.cuts.len() == self.machs.len() * self.directions_radians.len(), "a cut for each");

        for count in [self.machs.len(), self.directions_radians.len(), places] {
            bytes.extend((count as u16).to_le_bytes());
        }
        for number in self.machs.iter().chain(&self.directions_radians) {
            bytes.extend(number.to_le_bytes());
        }
        for cut in &self.cuts {
            bytes.extend(cut.length_meters.to_le_bytes());

            for curve in [&cut.areas_square_meters, &cut.lift_shares] {
                assert!(curve.len() == places, "every cut as fine");
                write_curve(&mut bytes, curve);
            }
        }

        bytes
    }

    pub(crate) fn read(mut bytes: Bytes<'_>) -> Result<Self, ReadError> {
        let [machs, directions, places] = [bytes.count()?, bytes.count()?, bytes.count()?];

        if machs == 0 || directions == 0 || places < 2 {
            return Err(ReadError::Damaged);
        }

        let machs = bytes.axis(machs)?;
        let directions_radians = bytes.axis(directions)?;
        let mut cuts = Vec::new();

        for _ in 0..machs.len() * directions_radians.len() {
            let length_meters = bytes.number()?;

            if length_meters <= 0.0 {
                return Err(ReadError::Damaged);
            }

            cuts.push(Cut {
                length_meters,
                areas_square_meters: read_curve(&mut bytes, places)?,
                lift_shares: read_curve(&mut bytes, places)?,
            });
        }

        if bytes.is_empty() { Ok(Self { machs, directions_radians, cuts }) } else { Err(ReadError::Damaged) }
    }
}
