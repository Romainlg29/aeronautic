use crate::{Carried, Channel, FlightData};

/// The leading-edge flaps start down at this angle of attack, and go this far for each
/// radian past it, as `leadingEdgeFlaps` in `@aeronautic/controls` moves them.
const LEADING_FROM_RADIANS: f32 = 2.0 * core::f32::consts::PI / 180.0;
const LEADING_FOR_ALPHA: f32 = 1.4;

/// How soon the roll that a sideslip makes levels off, as measured on the F-16: up to the
/// first of these angles of attack, and less and less until the second, where it is parted
/// air that rolls it and that does not level off.
const SLIP_ROLL_LEVELS: f32 = 3.3;
const LEVELS_TO_RADIANS: f32 = core::f32::consts::PI / 12.0;
const LEVELS_UNTIL_RADIANS: f32 = core::f32::consts::PI / 6.0;

/// The air that comes past an aircraft, and how it turns in it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Air {
    pub density_kilograms_per_cubic_meter: f32,
    pub speed_meters_per_second: f32,
    pub mach: f32,
    /// Positive with the air from below, from -π to π
    pub angle_of_attack_radians: f32,
    /// The sine of the sideslip, positive with the air from the right
    pub sideslip_sine: f32,
    /// How fast the aircraft turns, radians a second: nose up, nose left, right wing up
    pub turn: [f32; 3],
}

/// Where the pilot's controls are, as `PilotInput` in `@aeronautic/flight-model`: stick
/// aft, stick right and right pedal are positive, from -1 to 1. The rest go from 0 to 1.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Controls {
    pub pitch: f32,
    pub roll: f32,
    pub yaw: f32,
    pub flaps: f32,
    pub airbrake: f32,
    pub gear: f32,
    /// How far down the leading-edge flaps are, or `None` to have them follow the angle
    /// of attack and the flaps, as a fighter's do by themselves
    pub leading_edge_flaps: Option<f32>,
}

/// What the air does to an aircraft, in its own axes: x right, y up, z aft.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Push {
    /// Newtons
    pub force: [f32; 3],
    /// Newton metres about the centre of mass that it was captured with, right-handed:
    /// nose up, nose left, right wing up
    pub moment: [f32; 3],
}

impl Push {
    /// The same about a centre of mass that is elsewhere: so many metres right, up and
    /// aft of the one that it was captured with.
    pub fn about(self, [right, up, aft]: [f32; 3]) -> Self {
        let [x, y, z] = self.force;

        Self {
            force: self.force,
            moment: [
                self.moment[0] - (up * z - aft * y),
                self.moment[1] - (aft * x - right * z),
                self.moment[2] - (right * y - up * x),
            ],
        }
    }
}

fn magnitude(value: f32) -> f32 {
    if value < 0.0 { -value } else { value }
}

/// How much of a sideslip rolls the aircraft at an angle of attack.
fn rolling_slip(slip: f32, angle_of_attack_radians: f32) -> f32 {
    let past = LEVELS_UNTIL_RADIANS - magnitude(angle_of_attack_radians);
    let share = (past / (LEVELS_UNTIL_RADIANS - LEVELS_TO_RADIANS)).clamp(0.0, 1.0);

    slip / (1.0 + SLIP_ROLL_LEVELS * share * slip * slip)
}

impl FlightData {
    /// What the air pushes the aircraft with and turns it by. The engines and the weight
    /// are yours to add.
    pub fn push(&self, air: &Air, controls: &Controls) -> Push {
        self.push_carrying(air, controls, &Carried::default())
    }

    /// The same with stores on or a bay open, which `carrying` adds up. Their weight is
    /// yours to add too: `Carried::mass_kilograms` and the two after it have it.
    pub fn push_carrying(&self, air: &Air, controls: &Controls, carried: &Carried) -> Push {
        let mut push = self.push_clean(air, controls);
        let on_machs = self.on_machs(air.mach);
        let pressure =
            air.density_kilograms_per_cubic_meter * air.speed_meters_per_second * air.speed_meters_per_second
                / 2.0;

        for (each, amount) in [(&self.gear_carried, controls.gear), (carried, 1.0)] {
            let [force, moment] = each.push(on_machs, air.sideslip_sine, air.angle_of_attack_radians);

            for axis in 0..3 {
                push.force[axis] += pressure * amount * force[axis];
                push.moment[axis] += pressure * amount * moment[axis];
            }
        }

        push
    }

    /// How far down the leading-edge flaps are, 0 to 1, where they follow by themselves.
    pub fn leading_edge_flaps(&self, angle_of_attack_radians: f32, flaps: f32) -> f32 {
        let most = self.reference.leading_edge_flap_radians;

        if most <= 0.0 {
            return 0.0;
        }

        let past = (angle_of_attack_radians - LEADING_FROM_RADIANS).max(0.0);

        (past * LEADING_FOR_ALPHA / most + flaps).clamp(0.0, 1.0)
    }

    fn push_clean(&self, air: &Air, controls: &Controls) -> Push {
        let row = self.row(air.mach, air.angle_of_attack_radians);
        let of = |channel: Channel| row[channel as usize];
        let slip = air.sideslip_sine;
        // The wing feels only the air that comes straight along it
        let straight = 1.0 - slip * slip;
        let [pitch, roll, yaw] = [controls.pitch, controls.roll, controls.yaw];
        let mass = air.density_kilograms_per_cubic_meter * air.speed_meters_per_second / 2.0;
        let pressure = mass * air.speed_meters_per_second;
        // A turn does the same over the speed, so that nothing is lost standing still
        let turn = air.turn.map(|rate| rate * mass);
        let reference = &self.reference;
        // The body, broadside to the wind
        let across = -slip * magnitude(slip) * reference.crossflow_square_meters;
        // A gear that was measured is added with what else is carried
        let gear = if self.gear().is_some() { 0.0 } else { reference.gear_drag_square_meters };
        let dirty = controls.airbrake * reference.airbrake_drag_square_meters + controls.gear * gear;
        let leading = controls
            .leading_edge_flaps
            .unwrap_or_else(|| self.leading_edge_flaps(air.angle_of_attack_radians, controls.flaps));
        let led = |linear: Channel, square: Channel| leading * (of(linear) + leading * of(square));
        let steady = [
            slip * of(Channel::SlipRight)
                + across
                + roll * of(Channel::RollRight)
                + yaw * of(Channel::YawRight),
            straight
                * (of(Channel::Up)
                    + pitch * of(Channel::PullUp)
                    + controls.flaps * of(Channel::FlapsUp)
                    + led(Channel::LeadingUp, Channel::LeadingSquareUp)),
            of(Channel::Aft)
                + dirty
                + pitch * pitch * of(Channel::PullAft)
                + yaw * yaw * of(Channel::YawAft)
                + controls.flaps * of(Channel::FlapsAft)
                + led(Channel::LeadingAft, Channel::LeadingSquareAft),
        ];
        let steady_turn = [
            straight
                * (of(Channel::NoseUp)
                    + pitch * of(Channel::PullNoseUp)
                    + controls.flaps * of(Channel::FlapsNoseUp)
                    + led(Channel::LeadingNoseUp, Channel::LeadingSquareNoseUp)),
            slip * of(Channel::SlipNoseLeft)
                + across * reference.crossflow_at_meters
                + roll * of(Channel::RollNoseLeft)
                + yaw * of(Channel::YawNoseLeft),
            rolling_slip(slip, air.angle_of_attack_radians) * of(Channel::SlipWingUp)
                + roll * of(Channel::RollWingUp)
                + yaw * of(Channel::YawWingUp),
        ];

        Push {
            force: [
                pressure * steady[0]
                    + turn[1] * of(Channel::YawRateRight)
                    + turn[2] * of(Channel::RollRateRight),
                pressure * steady[1] + turn[0] * of(Channel::PitchRateUp),
                pressure * steady[2],
            ],
            moment: [
                pressure * steady_turn[0] + turn[0] * of(Channel::PitchRateNoseUp),
                pressure * steady_turn[1]
                    + turn[1] * of(Channel::YawRateNoseLeft)
                    + turn[2] * of(Channel::RollRateNoseLeft),
                pressure * steady_turn[2]
                    + turn[1] * of(Channel::YawRateWingUp)
                    + turn[2] * of(Channel::RollRateWingUp),
            ],
        }
    }
}
