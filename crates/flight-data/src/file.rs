use crate::Channel;
use alloc::vec::Vec;
use core::fmt;

/// What the file is told by, before its version.
const MAGIC: [u8; 4] = *b"AFLT";
/// Bumped whenever the layout changes, so that an old file is refused and not misread.
pub const VERSION: u32 = 1;
/// How finely a number is told, over the greatest of its channel.
const STEPS: f32 = 32767.0;

/// What an aircraft is besides its tables. Places are in its own axes, x right, y up and
/// z aft, from the model's origin.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Reference {
    pub wing_area_square_meters: f32,
    pub span_meters: f32,
    /// The wing's mean aerodynamic chord
    pub chord_meters: f32,
    pub length_meters: f32,
    /// What every turn is about
    pub centre_of_mass_meters: [f32; 3],
    /// What it takes to turn it nose up, nose left and right wing up, for each kilogram:
    /// a jet fighter's, for its span and length
    pub inertia_square_meters: [f32; 3],
    pub wetted_area_square_meters: f32,
    /// The drag of the air brakes and of the gear, all the way out
    pub airbrake_drag_square_meters: f32,
    pub gear_drag_square_meters: f32,
    /// What the wind meets from the side, and how far aft of the centre of mass
    pub crossflow_square_meters: f32,
    pub crossflow_at_meters: f32,
    /// Where it starts to stall
    pub stall_radians: f32,
}

const REFERENCE_NUMBERS: usize = 16;

impl Reference {
    fn to_numbers(self) -> [f32; REFERENCE_NUMBERS] {
        let [x, y, z] = self.centre_of_mass_meters;
        let [pitch, yaw, roll] = self.inertia_square_meters;

        [
            self.wing_area_square_meters,
            self.span_meters,
            self.chord_meters,
            self.length_meters,
            x,
            y,
            z,
            pitch,
            yaw,
            roll,
            self.wetted_area_square_meters,
            self.airbrake_drag_square_meters,
            self.gear_drag_square_meters,
            self.crossflow_square_meters,
            self.crossflow_at_meters,
            self.stall_radians,
        ]
    }

    fn from_numbers(numbers: [f32; REFERENCE_NUMBERS]) -> Self {
        let [area, span, chord, length, x, y, z, pitch, yaw, roll, wetted, airbrake, gear, across, at, stall] =
            numbers;

        Self {
            wing_area_square_meters: area,
            span_meters: span,
            chord_meters: chord,
            length_meters: length,
            centre_of_mass_meters: [x, y, z],
            inertia_square_meters: [pitch, yaw, roll],
            wetted_area_square_meters: wetted,
            airbrake_drag_square_meters: airbrake,
            gear_drag_square_meters: gear,
            crossflow_square_meters: across,
            crossflow_at_meters: at,
            stall_radians: stall,
        }
    }
}

/// How an aircraft flies.
#[derive(Clone, Debug, PartialEq)]
pub struct FlightData {
    pub reference: Reference,
    /// Growing, and at least two of each
    machs: Vec<f32>,
    alphas: Vec<f32>,
    /// `Channel::COUNT` numbers for each angle of each Mach number
    rows: Vec<f32>,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ReadError {
    /// It does not start as one
    NotFlightData,
    /// Written by another version of the capture: capture the model again
    OtherVersion(u32),
    /// It ends too early, or holds what no capture writes
    Damaged,
}

impl fmt::Display for ReadError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotFlightData => formatter.write_str("not a file of aeronautic-flight-capture"),
            Self::OtherVersion(version) => {
                write!(formatter, "version {version}, and this reads {VERSION}: capture the model again")
            }
            Self::Damaged => formatter.write_str("damaged: capture the model again, or fetch it again"),
        }
    }
}

impl core::error::Error for ReadError {}

/// Takes a file apart from its start.
struct Bytes<'a>(&'a [u8]);

impl Bytes<'_> {
    fn take<const COUNT: usize>(&mut self) -> Result<[u8; COUNT], ReadError> {
        let (taken, left) = self.0.split_first_chunk().ok_or(ReadError::Damaged)?;

        self.0 = left;

        Ok(*taken)
    }

    fn count(&mut self) -> Result<usize, ReadError> {
        Ok(usize::from(u16::from_le_bytes(self.take()?)))
    }

    fn number(&mut self) -> Result<f32, ReadError> {
        let number = f32::from_le_bytes(self.take()?);

        if number.is_finite() { Ok(number) } else { Err(ReadError::Damaged) }
    }

    /// Numbers that grow, as an axis of a table has them.
    fn axis(&mut self, count: usize) -> Result<Vec<f32>, ReadError> {
        let axis = (0..count).map(|_| self.number()).collect::<Result<Vec<_>, _>>()?;

        if axis.is_sorted_by(|one, two| one < two) { Ok(axis) } else { Err(ReadError::Damaged) }
    }
}

impl FlightData {
    /// Reads a file.
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, ReadError> {
        let mut bytes = Bytes(bytes);

        if bytes.take() != Ok(MAGIC) {
            return Err(ReadError::NotFlightData);
        }

        let version = u32::from_le_bytes(bytes.take()?);

        if version != VERSION {
            return Err(ReadError::OtherVersion(version));
        }

        let (mach_count, alpha_count) = (bytes.count()?, bytes.count()?);

        if mach_count < 2 || alpha_count < 2 {
            return Err(ReadError::Damaged);
        }

        let mut numbers = [0.0; REFERENCE_NUMBERS];

        for number in &mut numbers {
            *number = bytes.number()?;
        }

        let machs = bytes.axis(mach_count)?;
        let alphas = bytes.axis(alpha_count)?;
        let mut scales = [0.0; Channel::COUNT];

        for scale in &mut scales {
            *scale = bytes.number()? / STEPS;
        }

        let count = mach_count * alpha_count;

        if bytes.0.len() != count * Channel::COUNT * 2 {
            return Err(ReadError::Damaged);
        }

        let mut rows = alloc::vec![0.0; count * Channel::COUNT];

        // A channel after the other, as those compress better
        for (channel, scale) in scales.iter().enumerate() {
            for row in 0..count {
                rows[row * Channel::COUNT + channel] = f32::from(i16::from_le_bytes(bytes.take()?)) * scale;
            }
        }

        Ok(Self { reference: Reference::from_numbers(numbers), machs, alphas, rows })
    }

    /// Puts tables together: a row for each angle of each Mach number.
    ///
    /// # Panics
    ///
    /// If there are not as many rows as that, or more than a file can hold.
    pub fn new(
        reference: Reference,
        machs: Vec<f32>,
        alphas: Vec<f32>,
        rows: &[[f32; Channel::COUNT]],
    ) -> Self {
        assert!(rows.len() == machs.len() * alphas.len(), "a row for each angle of each Mach number");
        assert!(machs.len().max(alphas.len()) <= usize::from(u16::MAX), "too fine for a file");

        Self { reference, machs, alphas, rows: rows.concat() }
    }

    /// The file that holds this. Reading it gives each number to 1/32767 of the greatest
    /// of its channel.
    pub fn to_bytes(&self) -> Vec<u8> {
        let mut bytes = Vec::new();

        bytes.extend(MAGIC);
        bytes.extend(VERSION.to_le_bytes());
        bytes.extend((self.machs.len() as u16).to_le_bytes());
        bytes.extend((self.alphas.len() as u16).to_le_bytes());

        let of_channel = |channel: usize| self.rows.iter().skip(channel).step_by(Channel::COUNT).copied();
        let scales: Vec<f32> = (0..Channel::COUNT)
            .map(|channel| of_channel(channel).fold(0.0, |most, value| value.max(-value).max(most)))
            .collect();

        for number in self.reference.to_numbers().iter().chain(&self.machs).chain(&self.alphas).chain(&scales)
        {
            bytes.extend(number.to_le_bytes());
        }

        for (channel, scale) in scales.iter().enumerate() {
            for value in of_channel(channel) {
                let steps = if *scale > 0.0 { value / scale * STEPS } else { 0.0 };
                // To the nearest, without `round`, which needs `std`
                let nearest = if steps < 0.0 { steps - 0.5 } else { steps + 0.5 } as i16;

                bytes.extend(nearest.to_le_bytes());
            }
        }

        bytes
    }

    /// The Mach numbers that it was worked out at. Past either end the nearest holds.
    pub fn machs(&self) -> &[f32] {
        &self.machs
    }

    /// The angles of attack that it was worked out at, radians.
    pub fn alphas(&self) -> &[f32] {
        &self.alphas
    }

    /// All its numbers at a Mach number and an angle of attack, in the order of
    /// `Channel`: in a straight line between those that it was worked out at.
    pub fn row(&self, mach: f32, angle_of_attack_radians: f32) -> [f32; Channel::COUNT] {
        let (mach, mach_share) = between(&self.machs, mach);
        let (alpha, alpha_share) = between(&self.alphas, angle_of_attack_radians);
        let from = |mach: usize, alpha: usize| {
            let start = (mach * self.alphas.len() + alpha) * Channel::COUNT;

            &self.rows[start..start + Channel::COUNT]
        };
        let corners =
            [from(mach, alpha), from(mach, alpha + 1), from(mach + 1, alpha), from(mach + 1, alpha + 1)];
        let mut row = [0.0; Channel::COUNT];

        for (channel, value) in row.iter_mut().enumerate() {
            let [low, low_next, high, high_next] = corners.map(|corner| corner[channel]);
            let low = low + (low_next - low) * alpha_share;
            let high = high + (high_next - high) * alpha_share;

            *value = low + (high - low) * mach_share;
        }

        row
    }
}

/// The step of an axis that a value is on, and how far along it.
fn between(axis: &[f32], value: f32) -> (usize, f32) {
    let step = axis.partition_point(|at| *at <= value).clamp(1, axis.len() - 1) - 1;
    let share = (value - axis[step]) / (axis[step + 1] - axis[step]);
    // Neither before nor past the axis, and for no number at all its start
    let share = if share > 0.0 { share.min(1.0) } else { 0.0 };

    (step, share)
}
