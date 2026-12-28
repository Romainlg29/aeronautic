//! From what is linear about an aircraft to every angle of attack: its lift until it
//! stalls, the vortices of its leading edges until they burst, and a plate beyond.
use crate::body::Body;
use crate::linear::smooth_step;
use crate::loads::{Linear, Load, Motion};
use crate::planform::Trapezoid;
use aeronautic_flight_data::Channel;
use glam::DVec3;

/// A flat plate square to the wind.
const PLATE_DRAG: f64 = 1.17;
/// How far past its stall the flow goes on parting, radians.
const STALL_WIDTH: f64 = 0.26;
/// The most that a section lifts before it stalls.
const SECTION_MOST_LIFT: f64 = 1.35;
/// What vortices still lift once they have burst all the way.
const BURST_SHARE: f64 = 0.4;
/// What fins and controls still do in the wake of a stalled wing.
const WAKE_SHARE: f64 = 0.3;

/// Where the wing stalls and its vortices burst, radians.
#[derive(Clone, Copy, Debug)]
pub struct Stall {
    pub start: f64,
    /// Where vortices start to burst, and are burst to their start
    pub burst: f64,
    pub burst_apex: f64,
}

impl Stall {
    /// A wing whose flow holds to it stalls as its sections do. A sharp one that is well
    /// swept is held up by its vortices until those have burst.
    pub fn of(wing: &Trapezoid, slope: f64, sharpness: f64) -> Self {
        let sweep = wing.sweep_radians.to_degrees();
        // A line through Wentz and Kohlman's deltas
        let burst = (1.3 * (sweep - 47.0)).max(3.0).to_radians();
        let burst_apex = burst + 15_f64.to_radians();
        let attached = SECTION_MOST_LIFT * wing.sweep_at(0.25).cos() / slope;
        let held = sharpness * smooth_step(40.0, 55.0, sweep);
        let start = attached.max(attached + (burst_apex - attached) * held).min(0.7);

        Self { start, burst, burst_apex }
    }
}

/// What does not change with the angle of attack.
pub struct Airframe {
    pub stall: Stall,
    pub body: Body,
    /// Everything seen from above, broadside to the wind: its area, and where its middle
    /// is from the centre of mass
    pub plate_square_meters: f64,
    pub plate_at: DVec3,
    /// Rudders that open like jaws, both on one side
    pub drag_rudders: Load,
}

/// How much is left of what the flow does while it holds to the wing.
struct Holding {
    /// From 1 to 0
    attached: f64,
    /// Kirchhoff's share of the lift
    lift: f64,
    /// Of the vortices, what has not burst
    whole: f64,
    /// Of what fins and controls do
    wake: f64,
}

impl Holding {
    fn at(stall: &Stall, alpha: f64) -> Self {
        let steep = if alpha.cos() > 0.0 { alpha.abs() } else { std::f64::consts::FRAC_PI_2 };
        let attached = 1.0 - smooth_step(stall.start, stall.start + STALL_WIDTH, steep);
        let unburst = ((stall.burst_apex - steep) / (stall.burst_apex - stall.burst)).clamp(0.0, 1.0);

        Self {
            attached,
            lift: ((1.0 + attached.sqrt()) / 2.0).powi(2),
            whole: BURST_SHARE + (1.0 - BURST_SHARE) * unburst,
            wake: WAKE_SHARE + (1.0 - WAKE_SHARE) * attached,
        }
    }
}

impl Airframe {
    /// All the numbers of a file at one Mach number and angle of attack.
    pub fn row(&self, linear: &Linear, drag: f64, alpha: f64) -> [f32; Channel::COUNT] {
        let holding = Holding::at(&self.stall, alpha);
        let (sine, cosine) = alpha.sin_cos();
        let steep = sine * sine.abs();
        let along = cosine.abs();
        let potential = sine * along * holding.lift;
        let plate = DVec3::Y * PLATE_DRAG * self.plate_square_meters * (1.0 - holding.attached) * steep;
        let still = linear.of(Motion::Alpha) * potential
            + linear.vortex * (steep * holding.whole * holding.attached)
            + Load::at(self.plate_at, plate);
        let suction = linear.suction * sine * sine * holding.attached;
        let opposed = |motion: Motion| {
            linear.of(motion) * (holding.wake * along) + linear.with_alpha[motion as usize] * potential
        };
        let slip = opposed(Motion::Beta) + self.body.sideslip * cosine;
        let (yaw_rate, roll_rate) = (opposed(Motion::YawRate), opposed(Motion::RollRate));
        let (roll, yaw) = (opposed(Motion::Roll), opposed(Motion::Yaw) + self.drag_rudders * along);
        let alike = |motion: Motion| linear.of(motion) * (holding.wake * along);
        let (pitch_rate, pull, flaps) = (alike(Motion::PitchRate), alike(Motion::Pull), alike(Motion::Flaps));
        // A control in a wake leans back less, as it lifts less
        let share = holding.wake * along;
        let mut row = [0.0; Channel::COUNT];
        let mut put = |channel: Channel, value: f64| row[channel as usize] = value as f32;

        put(Channel::Up, still.force.y + drag * sine);
        put(Channel::Aft, drag * cosine - suction);
        put(Channel::NoseUp, still.moment.x);
        put(Channel::SlipRight, slip.force.x);
        put(Channel::SlipNoseLeft, slip.moment.y);
        put(Channel::SlipWingUp, slip.moment.z);
        put(Channel::PitchRateUp, pitch_rate.force.y);
        put(Channel::PitchRateNoseUp, pitch_rate.moment.x);
        put(Channel::YawRateRight, yaw_rate.force.x);
        put(Channel::YawRateNoseLeft, yaw_rate.moment.y);
        put(Channel::YawRateWingUp, yaw_rate.moment.z);
        put(Channel::RollRateRight, roll_rate.force.x);
        put(Channel::RollRateNoseLeft, roll_rate.moment.y);
        put(Channel::RollRateWingUp, roll_rate.moment.z);
        put(Channel::PullUp, pull.force.y);
        put(Channel::PullNoseUp, pull.moment.x);
        put(Channel::PullAft, linear.pull_drag * share);
        put(Channel::RollRight, roll.force.x);
        put(Channel::RollNoseLeft, roll.moment.y);
        put(Channel::RollWingUp, roll.moment.z);
        put(Channel::YawRight, yaw.force.x);
        put(Channel::YawNoseLeft, yaw.moment.y);
        put(Channel::YawWingUp, yaw.moment.z);
        put(Channel::YawAft, yaw.force.z);
        put(Channel::FlapsUp, flaps.force.y);
        put(Channel::FlapsAft, linear.flap_drag * share);
        put(Channel::FlapsNoseUp, flaps.moment.x);

        row
    }
}
