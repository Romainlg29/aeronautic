//! Where the lift is, out along the wing: the section `LIFT` of a file.
use crate::file::{Bytes, FlightData, ReadError};
use crate::sections::Tag;
use alloc::vec::Vec;

pub(crate) const LIFT: Tag = *b"LIFT";
/// How finely a number is told, over the greatest of its kind.
const STEPS: f32 = 32767.0;

/// What lifts, each spread along the span in its own way.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(usize)]
pub enum Lifting {
    /// The flow that holds to the wing, for each radian of angle of attack
    Alpha,
    /// The leading-edge flaps, the stick aft and the flaps, each all the way
    Leading,
    Pull,
    Flaps,
    /// The stick all the way right. This and the next three do the opposite on the left
    Roll,
    /// Turning about z, right wing up, a radian for each metre flown
    RollRate,
    /// The sine of a sideslip, air from the right, and what it does besides for each
    /// radian of angle of attack
    Slip,
    SlipForAlpha,
    /// The vortices of the leading edges: the share of their lift, both wings together
    Vortex,
}

impl Lifting {
    pub const COUNT: usize = Self::ALL.len();
    /// In the file's order.
    pub const ALL: [Self; 9] = [
        Self::Alpha,
        Self::Leading,
        Self::Pull,
        Self::Flaps,
        Self::Roll,
        Self::RollRate,
        Self::Slip,
        Self::SlipForAlpha,
        Self::Vortex,
    ];
}

/// How the lift spreads along the span. The right wing's, in strips from the middle out:
/// the longest stretch of each, which past the body is the wing.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct LiftSpread {
    /// Where the strips start, and where the last ends, metres out
    pub edges_meters: Vec<f32>,
    /// What of a control's lift is left at each angle of attack, once the wing stalls
    pub controls: Vec<f32>,
    /// What the leading edges' vortices push up with, over the dynamic pressure: every
    /// angle of a Mach number, then the next's. The leading-edge flaps follow the angle
    pub vortex_square_meters: Vec<f32>,
    /// What pushes each strip up, square metres: for each `Lifting`, for each Mach number,
    /// the strips, and then the rest of that side, a canard or a tailplane
    pub strips_square_meters: Vec<f32>,
}

impl LiftSpread {
    /// The strips and the rest, of one kind at one of the Mach numbers.
    pub fn strips(&self, lifting: Lifting, mach: usize) -> &[f32] {
        let entries = self.edges_meters.len();
        let machs = self.strips_square_meters.len() / entries / Lifting::COUNT;
        let start = (lifting as usize * machs + mach) * entries;

        &self.strips_square_meters[start..start + entries]
    }

    pub(crate) fn fits(&self, machs: usize, alphas: usize) -> bool {
        self.edges_meters.len() > 1
            && self.controls.len() == alphas
            && self.vortex_square_meters.len() == machs * alphas
            && self.strips_square_meters.len() == Lifting::COUNT * machs * self.edges_meters.len()
    }

    pub(crate) fn write(&self) -> Vec<u8> {
        let mut bytes = Vec::new();
        let each = self.strips_square_meters.len() / Lifting::COUNT;
        let tables =
            || core::iter::once(&self.vortex_square_meters[..]).chain(self.strips_square_meters.chunks(each));
        let greatest = |table: &[f32]| table.iter().fold(0.0, |most: f32, value| most.max(value.max(-value)));

        bytes.extend((self.edges_meters.len() as u16 - 1).to_le_bytes());
        bytes.extend((Lifting::COUNT as u16).to_le_bytes());

        for number in self.edges_meters.iter().chain(&self.controls).copied().chain(tables().map(greatest)) {
            bytes.extend(number.to_le_bytes());
        }

        for table in tables() {
            let most = greatest(table);

            for value in table {
                bytes.extend(nearest(if most > 0.0 { value / most * STEPS } else { 0.0 }).to_le_bytes());
            }
        }

        bytes
    }

    pub(crate) fn read(data: &[u8], machs: usize, alphas: usize) -> Result<Self, ReadError> {
        let mut bytes = Bytes::new(data);
        let (strips, kinds) = (bytes.count()?, bytes.count()?);

        if strips == 0 || kinds != Lifting::COUNT {
            return Err(ReadError::Damaged);
        }

        let edges_meters = bytes.axis(strips + 1)?;
        let controls = bytes.list(alphas)?;
        let greatest = bytes.list(1 + kinds)?;
        let mut table = |count: usize, most: f32| -> Result<Vec<f32>, ReadError> {
            let steps = bytes.slice(count * 2)?;

            Ok(steps
                .as_chunks()
                .0
                .iter()
                .map(|step| f32::from(i16::from_le_bytes(*step)) * (most / STEPS))
                .collect())
        };
        let vortex_square_meters = table(machs * alphas, greatest[0])?;
        let mut strips_square_meters = Vec::new();

        for most in &greatest[1..] {
            strips_square_meters.extend(table(machs * (strips + 1), *most)?);
        }

        if !bytes.is_empty() {
            return Err(ReadError::Damaged);
        }

        Ok(Self { edges_meters, controls, vortex_square_meters, strips_square_meters })
    }
}

/// To the nearest, without `round`, which needs `std`.
pub(crate) fn nearest(steps: f32) -> i16 {
    (if steps < 0.0 { steps - 0.5 } else { steps + 0.5 }) as i16
}

impl FlightData {
    /// The same with where its lift is.
    ///
    /// # Panics
    ///
    /// If its tables are not for the same Mach numbers and angles.
    pub fn with_lift_spread(mut self, spread: LiftSpread) -> Self {
        assert!(
            spread.fits(self.machs().len(), self.alphas().len()),
            "a number for each Mach number and angle"
        );
        self.lift_spread = Some(spread);

        self
    }

    /// Where its lift is along the span, or `None` in a file from before that was saved.
    pub fn lift_spread(&self) -> Option<&LiftSpread> {
        self.lift_spread.as_ref()
    }
}
