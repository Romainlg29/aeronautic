use crate::file::{Bytes, ReadError};
use alloc::string::String;
use alloc::vec::Vec;
use core::fmt;

/// The gear is one too, but the controls say how far down it is.
pub(crate) const GEAR: &str = "gear";
const PLACES: usize = 11;

/// Something that an aircraft may have on or open besides its own shape: a store, a
/// pylon, a bay. Several at once add up.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Addition {
    pub name: String,
    /// Its drag at each Mach number of the tables, over the dynamic pressure
    pub drag_square_meters: Vec<f32>,
    /// Where that pulls: right, up and aft of the centre of mass
    pub drag_at_meters: [f32; 3],
    /// How it is pushed left, for the sine of the sideslip, and where
    pub side_square_meters: f32,
    pub side_at_meters: [f32; 3],
    /// How it is pushed up, for the sine of the angle of attack, and where
    pub up_square_meters: f32,
    pub up_at_meters: [f32; 3],
    /// What it weighs besides the aircraft, or 0 if the capture was not told, and where
    pub mass_kilograms: f32,
    pub mass_at_meters: [f32; 3],
}

impl Addition {
    pub(crate) fn write(&self, bytes: &mut Vec<u8>) {
        let ([a, b, c], [d, e, f], [g, h, i]) = (self.drag_at_meters, self.side_at_meters, self.up_at_meters);
        let places = [a, b, c, self.side_square_meters, d, e, f, self.up_square_meters, g, h, i];

        bytes.extend((self.name.len() as u16).to_le_bytes());
        bytes.extend(self.name.as_bytes());

        for number in places.iter().chain(&self.drag_square_meters) {
            bytes.extend(number.to_le_bytes());
        }
    }

    pub(crate) fn read(bytes: &mut Bytes<'_>, machs: usize) -> Result<Self, ReadError> {
        let length = bytes.count()?;
        let name = core::str::from_utf8(bytes.slice(length)?).map_err(|_| ReadError::Damaged)?.into();
        let [a, b, c, side, d, e, f, up, g, h, i] = bytes.numbers::<PLACES>()?;

        Ok(Self {
            name,
            drag_square_meters: (0..machs).map(|_| bytes.number()).collect::<Result<_, _>>()?,
            drag_at_meters: [a, b, c],
            side_square_meters: side,
            side_at_meters: [d, e, f],
            up_square_meters: up,
            up_at_meters: [g, h, i],
            ..Self::default()
        })
    }
}

/// All that an aircraft carries, added up: `FlightData::carrying` makes one. Make it
/// again when a store leaves or a bay opens, and not each step.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Carried {
    /// At each Mach number: the drag, and that times how far right and up it is
    pub(crate) drag: Vec<[f32; 3]>,
    /// The push left, and that times how far up and aft it is
    pub(crate) side: [f32; 3],
    /// The push up, and that times how far right and aft it is
    pub(crate) up: [f32; 3],
    mass: f32,
    /// The mass times where it is, right, up and aft
    mass_at: [f32; 3],
    inertia: [f32; 3],
}

impl Carried {
    pub(crate) fn add(&mut self, addition: &Addition, amount: f32) {
        self.drag.resize(self.drag.len().max(addition.drag_square_meters.len()), [0.0; 3]);

        let grow = |sums: &mut [f32; 3], push: f32, [one, two]: [f32; 2]| {
            sums[0] += push * amount;
            sums[1] += push * amount * one;
            sums[2] += push * amount * two;
        };
        let ([right, up, _], [_, side_up, side_aft], [up_right, _, up_aft]) =
            (addition.drag_at_meters, addition.side_at_meters, addition.up_at_meters);

        let mass = addition.mass_kilograms * amount;
        let squares = addition.mass_at_meters.map(|at| at * at);

        self.mass += mass;

        for axis in 0..3 {
            self.mass_at[axis] += mass * addition.mass_at_meters[axis];
            self.inertia[axis] += mass * (squares[(axis + 1) % 3] + squares[(axis + 2) % 3]);
        }
        for (sums, drag) in self.drag.iter_mut().zip(&addition.drag_square_meters) {
            grow(sums, *drag, [right, up]);
        }
        grow(&mut self.side, addition.side_square_meters, [side_up, side_aft]);
        grow(&mut self.up, addition.up_square_meters, [up_right, up_aft]);
    }

    /// What all of it weighs, to add to the aircraft's own.
    pub fn mass_kilograms(&self) -> f32 {
        self.mass
    }

    /// The middle of its mass: right, up and aft of the centre of mass that the aircraft was
    /// captured with.
    pub fn mass_at_meters(&self) -> [f32; 3] {
        if self.mass > 0.0 { self.mass_at.map(|sum| sum / self.mass) } else { [0.0; 3] }
    }

    /// What it takes to turn it about that same centre, nose up, nose left and right wing
    /// up, as if each store was all at one place.
    pub fn inertia_kilogram_square_meters(&self) -> [f32; 3] {
        self.inertia
    }

    /// What it pushes with and turns by over the dynamic pressure, `share` of the way
    /// from one Mach number of the tables to the next.
    pub(crate) fn push(&self, (step, share): (usize, f32), slip: f32, angle: f32) -> [[f32; 3]; 2] {
        let (Some(low), Some(high)) = (self.drag.get(step), self.drag.get(step + 1)) else {
            return [[0.0; 3]; 2];
        };
        let drag: [f32; 3] = core::array::from_fn(|index| low[index] + (high[index] - low[index]) * share);
        let (sine, cosine) = sine_and_cosine(angle);
        let aft = drag.map(|each| each * cosine);
        let left = self.side.map(|each| each * slip);
        let up = self.up.map(|each| each * sine);

        // The drag goes with the wind, and so a little left and up as well
        [
            [-left[0] - drag[0] * slip, up[0] + drag[0] * sine, aft[0]],
            [aft[2] - up[2], -left[2] - aft[1], up[1] + left[1]],
        ]
    }
}

/// An angle from -π to π. By hand, as `libm`'s need not be the same bits everywhere.
fn sine_and_cosine(angle: f32) -> (f32, f32) {
    use core::f32::consts::{FRAC_PI_2, PI};

    let size = if angle < 0.0 { -angle } else { angle };
    let folded = if size > FRAC_PI_2 { PI - size } else { size };
    let sine = sine(folded);

    (if angle < 0.0 { -sine } else { sine }, if size > FRAC_PI_2 { -1.0 } else { 1.0 } * cosine(folded))
}

/// From 0 to π/2.
fn sine(angle: f32) -> f32 {
    let square = angle * angle;
    let series = 1.0 - square / 72.0 * (1.0 - square / 110.0);

    angle * (1.0 - square / 6.0 * (1.0 - square / 20.0 * (1.0 - square / 42.0 * series)))
}

fn cosine(angle: f32) -> f32 {
    sine(core::f32::consts::FRAC_PI_2 - angle)
}

/// A name that the file has no addition of.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Unknown(pub String);

impl fmt::Display for Unknown {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(formatter, "nothing was captured as {:?}: see FlightData::additions for what was", self.0)
    }
}

impl core::error::Error for Unknown {}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn has_the_sine_and_cosine_all_the_way_round() {
        for step in -180..=180 {
            let angle = (step as f32).to_radians();
            let (sine, cosine) = sine_and_cosine(angle);

            assert!((sine - libm_sine(angle)).abs() < 2e-6, "{step}");
            assert!((cosine - libm_sine(angle + core::f32::consts::FRAC_PI_2)).abs() < 2e-6, "{step}");
        }
    }

    fn libm_sine(angle: f32) -> f32 {
        extern crate std;

        f64::from(angle).sin() as f32
    }
}
