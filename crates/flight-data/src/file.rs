use crate::Channel;
use crate::addition::{Addition, Carried, GEAR, Unknown};
use crate::airflow::Airflow;
use crate::boom::Boom;
use crate::lift::{LIFT, LiftSpread, nearest};
use crate::sections::{Tag, sections, write_section};
use alloc::vec::Vec;
use core::fmt;

/// What the file is told by, before its version.
const MAGIC: [u8; 4] = *b"AFLT";
/// Bumped whenever the layout changes, so that an old file is refused and not misread.
///
/// Version 1 had no leading-edge flaps and no additions, and version 2 no sections. Both
/// are still read.
pub const VERSION: u32 = 3;
/// What the aircraft's sonic boom is worked out from.
const BOOM: Tag = *b"BOOM";
/// What the wind makes noise on.
const AIRFLOW: Tag = *b"FLOW";
/// What each addition weighs and where that is, four numbers each.
const MASS: Tag = *b"MASS";
/// How many channels version 1 had. They are the first of today's.
const FIRST_CHANNELS: usize = 27;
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
    /// How far down its leading-edge flaps go, or 0 without any
    pub leading_edge_flap_radians: f32,
}

const REFERENCE_NUMBERS: usize = 17;
/// The first of them, that version 1 had.
const FIRST_NUMBERS: usize = 16;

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
            self.leading_edge_flap_radians,
        ]
    }

    fn from_numbers(numbers: [f32; REFERENCE_NUMBERS]) -> Self {
        let [
            area,
            span,
            chord,
            length,
            x,
            y,
            z,
            pitch,
            yaw,
            roll,
            wetted,
            airbrake,
            gear,
            across,
            at,
            stall,
            leading,
        ] = numbers;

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
            leading_edge_flap_radians: leading,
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
    /// How far down it is comes with the controls, so it is not among the others
    gear: Option<Addition>,
    pub(crate) gear_carried: Carried,
    additions: Vec<Addition>,
    pub(crate) lift_spread: Option<LiftSpread>,
    boom: Option<Boom>,
    airflow: Option<Airflow>,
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
            Self::NotFlightData => formatter.write_str("not a file of flight-capture"),
            Self::OtherVersion(version) => {
                write!(formatter, "version {version}, and this reads {VERSION}: capture the model again")
            }
            Self::Damaged => formatter.write_str("damaged: capture the model again, or fetch it again"),
        }
    }
}

impl core::error::Error for ReadError {}

/// Takes a file apart from its start.
pub(crate) struct Bytes<'a>(&'a [u8]);

impl<'a> Bytes<'a> {
    pub(crate) fn new(bytes: &'a [u8]) -> Self {
        Self(bytes)
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    pub(crate) fn take<const COUNT: usize>(&mut self) -> Result<[u8; COUNT], ReadError> {
        let (taken, left) = self.0.split_first_chunk().ok_or(ReadError::Damaged)?;

        self.0 = left;

        Ok(*taken)
    }

    pub(crate) fn slice(&mut self, length: usize) -> Result<&'a [u8], ReadError> {
        let (taken, left) = self.0.split_at_checked(length).ok_or(ReadError::Damaged)?;

        self.0 = left;

        Ok(taken)
    }

    pub(crate) fn numbers<const COUNT: usize>(&mut self) -> Result<[f32; COUNT], ReadError> {
        let mut numbers = [0.0; COUNT];

        for number in &mut numbers {
            *number = self.number()?;
        }

        Ok(numbers)
    }

    pub(crate) fn count(&mut self) -> Result<usize, ReadError> {
        Ok(usize::from(u16::from_le_bytes(self.take()?)))
    }

    pub(crate) fn number(&mut self) -> Result<f32, ReadError> {
        let number = f32::from_le_bytes(self.take()?);

        if number.is_finite() { Ok(number) } else { Err(ReadError::Damaged) }
    }

    pub(crate) fn list(&mut self, count: usize) -> Result<Vec<f32>, ReadError> {
        (0..count).map(|_| self.number()).collect()
    }

    /// Numbers that grow, as an axis of a table has them.
    pub(crate) fn axis(&mut self, count: usize) -> Result<Vec<f32>, ReadError> {
        let axis = self.list(count)?;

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

        let (channels, numbers) = match version {
            1 => (FIRST_CHANNELS, FIRST_NUMBERS),
            2 | VERSION => (Channel::COUNT, REFERENCE_NUMBERS),
            _ => return Err(ReadError::OtherVersion(version)),
        };
        let (mach_count, alpha_count) = (bytes.count()?, bytes.count()?);
        let addition_count = if version == 1 { 0 } else { bytes.count()? };

        if mach_count < 2 || alpha_count < 2 {
            return Err(ReadError::Damaged);
        }

        let mut reference = [0.0; REFERENCE_NUMBERS];

        for number in &mut reference[..numbers] {
            *number = bytes.number()?;
        }

        let machs = bytes.axis(mach_count)?;
        let alphas = bytes.axis(alpha_count)?;
        let mut scales = [0.0; Channel::COUNT];

        for scale in &mut scales[..channels] {
            *scale = bytes.number()? / STEPS;
        }

        let count = mach_count * alpha_count;

        // Before anything as large as a damaged file may say is set aside
        if bytes.0.len() < count * channels * 2 {
            return Err(ReadError::Damaged);
        }

        let mut rows = alloc::vec![0.0; count * Channel::COUNT];

        // A channel after the other, as those compress better
        for (channel, scale) in scales[..channels].iter().enumerate() {
            for row in 0..count {
                rows[row * Channel::COUNT + channel] = f32::from(i16::from_le_bytes(bytes.take()?)) * scale;
            }
        }

        let mut additions = (0..addition_count)
            .map(|_| Addition::read(&mut bytes, mach_count))
            .collect::<Result<Vec<_>, _>>()?;

        if version < 3 && !bytes.is_empty() {
            return Err(ReadError::Damaged);
        }

        let mut data = Self {
            reference: Reference::from_numbers(reference),
            machs,
            alphas,
            rows,
            gear: None,
            gear_carried: Carried::default(),
            additions: Vec::new(),
            lift_spread: None,
            boom: None,
            airflow: None,
        };

        for section in sections(bytes) {
            let (tag, held) = section?;

            match tag {
                LIFT => data.lift_spread = Some(LiftSpread::read(held, mach_count, alpha_count)?),
                MASS => read_masses(Bytes::new(held), &mut additions)?,
                BOOM => data.boom = Some(Boom::read(Bytes::new(held))?),
                AIRFLOW => {
                    let names: Vec<&str> = additions.iter().map(|addition| addition.name.as_str()).collect();

                    data.airflow = Some(Airflow::read(Bytes::new(held), &names)?);
                }
                _ => {}
            }
        }

        Ok(data.with_additions(additions))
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

        Self {
            reference,
            machs,
            alphas,
            rows: rows.concat(),
            gear: None,
            gear_carried: Carried::default(),
            additions: Vec::new(),
            lift_spread: None,
            boom: None,
            airflow: None,
        }
    }

    /// The same with what the aircraft may carry or open. One called `gear` is its
    /// landing gear, which goes with the controls.
    ///
    /// # Panics
    ///
    /// If one has not as many drags as there are Mach numbers.
    pub fn with_additions(mut self, additions: Vec<Addition>) -> Self {
        assert!(
            additions.iter().all(|addition| addition.drag_square_meters.len() == self.machs.len()),
            "a drag for each Mach number"
        );

        let (gear, others): (Vec<_>, Vec<_>) =
            additions.into_iter().partition(|addition| addition.name == GEAR);

        self.gear = gear.into_iter().next();
        self.gear_carried = Carried::default();
        self.additions = others;

        if let Some(gear) = &self.gear {
            self.gear_carried.add(gear, 1.0);
        }

        self
    }

    /// The same with what its sonic boom is worked out from.
    pub fn with_boom(mut self, boom: Boom) -> Self {
        self.boom = Some(boom);

        self
    }

    /// What its sonic boom is worked out from. Files before version 3 have none.
    pub fn boom(&self) -> Option<&Boom> {
        self.boom.as_ref()
    }

    /// The same with what the wind makes noise on. Give it the additions first.
    pub fn with_airflow(mut self, airflow: Airflow) -> Self {
        self.airflow = Some(airflow);

        self
    }

    /// What the wind makes noise on. Files from before that was measured have none.
    pub fn airflow(&self) -> Option<&Airflow> {
        self.airflow.as_ref()
    }

    /// The landing gear, if the model had one to measure. `Controls::gear` lowers it.
    pub fn gear(&self) -> Option<&Addition> {
        self.gear.as_ref()
    }

    /// What was captured besides the aircraft itself: its open bays, pylons and stores.
    pub fn additions(&self) -> &[Addition] {
        &self.additions
    }

    /// Adds up what the aircraft carries, for `push_carrying`: the name of each, and how
    /// much of it there is. 1 is all of it, and 0.5 a bay's doors on their way.
    ///
    /// # Errors
    ///
    /// If nothing was captured by one of the names.
    pub fn carrying<'a>(
        &self,
        carried: impl IntoIterator<Item = (&'a str, f32)>,
    ) -> Result<Carried, Unknown> {
        let mut sum = Carried::default();

        for (name, amount) in carried {
            let found = self.additions.iter().find(|addition| addition.name == name);

            sum.add(found.ok_or_else(|| Unknown(name.into()))?, amount);
        }

        Ok(sum)
    }

    /// The file that holds this. Reading it gives each number to 1/32767 of the greatest
    /// of its channel.
    pub fn to_bytes(&self) -> Vec<u8> {
        let mut bytes = Vec::new();

        bytes.extend(MAGIC);
        bytes.extend(VERSION.to_le_bytes());
        bytes.extend((self.machs.len() as u16).to_le_bytes());
        bytes.extend((self.alphas.len() as u16).to_le_bytes());
        bytes.extend(((self.additions.len() + usize::from(self.gear.is_some())) as u16).to_le_bytes());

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

                bytes.extend(nearest(steps).to_le_bytes());
            }
        }
        for addition in self.gear.iter().chain(&self.additions) {
            addition.write(&mut bytes);
        }
        if self.gear.iter().chain(&self.additions).any(|addition| addition.mass_kilograms > 0.0) {
            let masses: Vec<u8> = self
                .gear
                .iter()
                .chain(&self.additions)
                .flat_map(|addition| {
                    let [right, up, aft] = addition.mass_at_meters;

                    [addition.mass_kilograms, right, up, aft].map(f32::to_le_bytes)
                })
                .flatten()
                .collect();

            write_section(&mut bytes, MASS, &masses);
        }
        if let Some(spread) = &self.lift_spread {
            write_section(&mut bytes, LIFT, &spread.write());
        }
        if let Some(boom) = &self.boom {
            write_section(&mut bytes, BOOM, &boom.write());
        }
        if let Some(airflow) = &self.airflow {
            let names = self.gear.iter().chain(&self.additions).map(|addition| addition.name.as_str());

            write_section(&mut bytes, AIRFLOW, &airflow.write(names));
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
        self.row_at(self.on_machs(mach), angle_of_attack_radians)
    }

    /// The step of the Mach numbers that one is on, and how far along it.
    pub(crate) fn on_machs(&self, mach: f32) -> (usize, f32) {
        between(&self.machs, mach)
    }

    pub(crate) fn row_at(
        &self,
        (mach, mach_share): (usize, f32),
        angle_of_attack_radians: f32,
    ) -> [f32; Channel::COUNT] {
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

fn read_masses(mut bytes: Bytes<'_>, additions: &mut [Addition]) -> Result<(), ReadError> {
    for addition in additions {
        let [mass, right, up, aft] = bytes.numbers()?;

        if mass < 0.0 {
            return Err(ReadError::Damaged);
        }

        (addition.mass_kilograms, addition.mass_at_meters) = (mass, [right, up, aft]);
    }

    if bytes.is_empty() { Ok(()) } else { Err(ReadError::Damaged) }
}

/// The step of an axis that a value is on, and how far along it.
fn between(axis: &[f32], value: f32) -> (usize, f32) {
    let step = axis.partition_point(|at| *at <= value).clamp(1, axis.len() - 1) - 1;
    let share = (value - axis[step]) / (axis[step + 1] - axis[step]);
    // Neither before nor past the axis, and for no number at all its start
    let share = if share > 0.0 { share.min(1.0) } else { 0.0 };

    (step, share)
}
