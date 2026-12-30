//! From what is linear about an aircraft to every angle of attack: its lift until it
//! stalls, the vortices of its leading edges until they burst, and a plate beyond.
use crate::body::Body;
use crate::linear::smooth_step;
use crate::loads::{Linear, Load, Motion};
use crate::planform::{Planform, Trapezoid};
use aeronautic_flight_data::{Channel, FlightData, LiftSpread, Lifting};
use glam::DVec3;
use std::f64::consts::PI;

/// A flat plate square to the wind.
const PLATE_DRAG: f64 = 1.17;
/// How far past its stall the flow goes on parting, radians.
const STALL_WIDTH: f64 = 0.26;
/// The most that a section lifts before it stalls.
const SECTION_MOST_LIFT: f64 = 1.35;
/// What vortices still lift once they have burst all the way.
const BURST_SHARE: f64 = 0.4;
/// Wentz and Kohlman's deltas (NASA CR-98737, figure 7): how far their leading edges are
/// swept, and the angles that their vortices burst at the trailing edge and at the apex at.
const BURSTS: [[f64; 3]; 9] = [
    [40.0, 3.0, 18.0],
    [45.0, 3.0, 21.0],
    [50.0, 4.0, 24.5],
    [55.0, 11.0, 28.0],
    [60.0, 13.2, 33.0],
    [65.0, 19.5, 40.0],
    [70.0, 29.0, 47.5],
    [75.0, 37.0, 55.0],
    [80.0, 38.0, 62.0],
];
/// The sine of the angle past which a sharp edge is sucked forward no harder: 12 degrees,
/// on AGARD-B and on the F-16.
const MOST_SUCTION: f64 = 0.208;
/// What the controls on a wing, a tailplane and the fins still do deep in its stall, and
/// what fins still turn the nose into the wind with: all of it measured on the F-16.
const WING_SHARE: f64 = 0.15;
const TAIL_SHARE: f64 = 0.5;
const FIN_SHARE: f64 = 0.05;
const VANE_SHARE: f64 = 0.1;
/// Fins lose the wind from a side so far ahead of the wing's stall, radians, as what the
/// wing sheds reaches them.
const VANE_AHEAD: f64 = 0.15;
/// Once the flow has parted, the push on the plate is this share of the span towards the
/// wind, for the sine of the slip.
const PLATE_ASIDE: f64 = 0.025;

/// Where the wing stalls and its vortices burst, radians.
#[derive(Clone, Copy, Debug)]
pub struct Stall {
    pub start: f64,
    /// Where vortices start to burst, and are burst to their start
    pub burst: f64,
    pub burst_apex: f64,
    /// How far its edges are sharp enough for the flow to part along them, 0 to 1
    pub sharp: f64,
}

impl Stall {
    /// A wing whose flow holds to it stalls as its sections do. A sharp one that is well
    /// swept is held up by its vortices until those have burst, and half sharp is enough.
    pub fn of(wing: &Trapezoid, slope: f64, sharpness: f64) -> Self {
        let sweep = wing.sweep_radians.to_degrees();
        let [burst, burst_apex] = bursts(sweep).map(f64::to_radians);
        let attached = SECTION_MOST_LIFT * wing.sweep_at(0.25).cos() / slope;
        let sharp = (2.0 * sharpness).min(1.0);
        let held = sharp * smooth_step(40.0, 55.0, sweep);
        let start = attached.max(attached + (burst_apex - attached) * held).min(0.7);

        Self { start, burst, burst_apex, sharp }
    }
}

/// Where a delta's vortices start to burst, and are burst to the apex, degrees.
fn bursts(sweep_degrees: f64) -> [f64; 2] {
    let next = BURSTS.partition_point(|[sweep, ..]| *sweep <= sweep_degrees).clamp(1, BURSTS.len() - 1);
    let (from, to) = (BURSTS[next - 1], BURSTS[next]);
    let share = ((sweep_degrees - from[0]) / (to[0] - from[0])).clamp(0.0, 1.0);

    [1, 2].map(|angle| from[angle] + (to[angle] - from[angle]) * share)
}

/// What does not change with the angle of attack.
pub struct Airframe {
    pub stall: Stall,
    pub body: Body,
    /// Everything seen from above, broadside to the wind: its area, and where its middle
    /// is from the centre of mass
    pub plate_square_meters: f64,
    pub plate_at: DVec3,
    pub plate_length_meters: f64,
    pub span_meters: f64,
    /// Whether its stick turns a tailplane, which stalls after the wing
    pub has_tailplane: bool,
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
    /// Of the leading edges' suction, which grows no more once the flow parts all along them
    sucked: f64,
    /// Of what the controls on the wing do, and rolling
    wing: f64,
    /// Of what a tailplane does
    tail: f64,
    /// Of what the fins do for the pedals and in a turn, and for the wind from a side
    fins: f64,
    vane: f64,
}

impl Holding {
    /// `eased` is how much of the angle the leading edges do not feel.
    fn at(stall: &Stall, alpha: f64, eased: f64) -> Self {
        let steep = if alpha.cos() > 0.0 { (alpha - eased).abs() } else { std::f64::consts::FRAC_PI_2 };
        let attached = 1.0 - smooth_step(stall.start, stall.start + STALL_WIDTH, steep);
        // It leaps forward from the trailing edge, then slows: a square root is close to
        // what was measured between the two
        let burst = ((steep - stall.burst) / (stall.burst_apex - stall.burst)).clamp(0.0, 1.0).sqrt();

        Self {
            attached,
            lift: ((1.0 + attached.sqrt()) / 2.0).powi(2),
            whole: 1.0 - (1.0 - BURST_SHARE) * burst,
            sucked: 1.0 - stall.sharp * (1.0 - (MOST_SUCTION / steep.sin().max(MOST_SUCTION)).powi(2)),
            wing: 1.0 - (1.0 - WING_SHARE) * smooth_step(stall.start, stall.start + 0.6, steep),
            tail: 1.0 - (1.0 - TAIL_SHARE) * smooth_step(0.7, 1.05, steep),
            fins: 1.0 - (1.0 - FIN_SHARE) * smooth_step(0.58, 0.87, steep),
            vane: 1.0 - (1.0 - VANE_SHARE) * smooth_step(stall.start - VANE_AHEAD, stall.start + 0.35, steep),
        }
    }

    /// Of what the vortices lift
    fn vortex(&self) -> f64 {
        self.whole * self.attached
    }
}

/// The push square to a plate at an angle to the wind, over its area: Kirchhoff's wake with
/// the suction measured behind it (Hoerner, Fluid-Dynamic Drag), scaled to `PLATE_DRAG`.
fn plate_push(sine: f64) -> f64 {
    PLATE_DRAG * sine / (0.44 + 0.56 * sine.abs())
}

/// The sine of the angle of attack that the leading edges feel.
fn felt(alpha: f64, eased: f64) -> f64 {
    let (sine, cosine) = alpha.sin_cos();

    sine - eased * cosine.abs()
}

impl Airframe {
    /// The push on all of it as a plate, once the flow has parted.
    fn parted(&self, holding: &Holding, sine: f64) -> f64 {
        plate_push(sine) * self.plate_square_meters * (1.0 - holding.attached)
    }

    /// What it is pushed up and aft with, and turned nose up by, with no stick and its
    /// leading-edge flaps `leading` of the way down.
    fn still(&self, linear: &Linear, drag: f64, alpha: f64, leading: f64) -> [f64; 3] {
        let eased = leading * linear.leading.eased_radians + linear.built.eased_radians;
        let holding = Holding::at(&self.stall, alpha, eased);
        let (sine, cosine) = alpha.sin_cos();
        let along = cosine.abs();
        let plate = DVec3::Y * self.parted(&holding, sine);
        // Ahead of its middle, until it is square to the wind (Rayleigh)
        let ahead = self.plate_length_meters * 0.75 * cosine / (4.0 + PI * sine.abs());
        let felt = felt(alpha, eased);
        let load = linear.of(Motion::Alpha) * (sine * along * holding.lift)
            + linear.of(Motion::Built) * (along * holding.lift)
            + linear.of(Motion::Leading) * (leading * along * holding.wing)
            + linear.vortex * (felt * felt.abs() * holding.vortex())
            + Load::at(self.plate_at - DVec3::Z * ahead, plate);
        let thrust = linear.suction * (felt * felt * holding.sucked + linear.built_uneven)
            + leading * (linear.leading.thrust_for_alpha * sine + leading * linear.leading.thrust)
            + linear.built.thrust_for_alpha * sine
            + linear.built.thrust
            + leading * linear.built_on_leading;

        [load.force.y + drag * sine, drag * cosine - thrust * holding.attached, load.moment.x]
    }

    /// Where all of it lifts along the span, for the tables that `data` already has.
    pub fn spread(&self, planform: &Planform, linears: &[Linear], data: &FlightData) -> LiftSpread {
        let out = planform.strips.iter().map(|strip| strip.outer as f32);
        let vortex = |linear: &Linear, alpha: f32| {
            let leading = f64::from(data.leading_edge_flaps(alpha, 0.0));
            let eased = leading * linear.leading.eased_radians + linear.built.eased_radians;
            let felt = felt(f64::from(alpha), eased);
            let holding = Holding::at(&self.stall, f64::from(alpha), eased);

            (linear.vortex.force.y * felt * felt.abs() * holding.vortex()) as f32
        };
        let controls = |alpha: &f32| Holding::at(&self.stall, f64::from(*alpha), 0.0).wing as f32;
        let strips = |lifting: Lifting| {
            linears.iter().flat_map(move |linear| {
                let strips = linear.spread[lifting];
                let whole = 2.0 * strips.iter().sum::<f64>();
                // Of the vortices, only where they are
                let over = if lifting == Lifting::Vortex && whole > 0.0 { whole } else { 1.0 };

                strips.map(|strip| (strip / over) as f32)
            })
        };

        LiftSpread {
            edges_meters: std::iter::once(0.0).chain(out).collect(),
            controls: data.alphas().iter().map(controls).collect(),
            vortex_square_meters: linears
                .iter()
                .flat_map(|linear| data.alphas().iter().map(move |alpha| vortex(linear, *alpha)))
                .collect(),
            strips_square_meters: Lifting::ALL.into_iter().flat_map(strips).collect(),
        }
    }

    /// All the numbers of a file at one Mach number and angle of attack.
    pub fn row(&self, linear: &Linear, drag: f64, alpha: f64) -> [f32; Channel::COUNT] {
        let holding = Holding::at(&self.stall, alpha, linear.built.eased_radians);
        let (sine, cosine) = alpha.sin_cos();
        let along = cosine.abs();
        // What it lifts at no angle leans with a slip as well
        let level = linear.of(Motion::Built).force.y / linear.of(Motion::Alpha).force.y;
        let potential = (sine + level) * along * holding.lift;
        let [still, half, full] = [0.0, 0.5, 1.0].map(|leading| self.still(linear, drag, alpha, leading));
        // The curve through none, half and all of the leading-edge flaps
        let square = |index: usize| 2.0 * (full[index] - 2.0 * half[index] + still[index]);
        let line = |index: usize| full[index] - still[index] - square(index);
        let opposed = |motion: Motion, share: f64| {
            linear.of(motion) * share + linear.with_alpha[motion as usize] * potential
        };
        let slip = opposed(Motion::Beta, holding.vane) + self.body.sideslip * cosine;
        let yaw_rate = opposed(Motion::YawRate, holding.fins);
        let roll_rate = opposed(Motion::RollRate, holding.wing);
        let roll = opposed(Motion::Roll, holding.wing);
        let yaw = opposed(Motion::Yaw, holding.fins) + self.drag_rudders * along;
        let stick = if self.has_tailplane { holding.tail } else { holding.wing };
        let pitch_rate = linear.of(Motion::PitchRate) * holding.tail;
        let pull = linear.of(Motion::Pull) * stick;
        let flaps = linear.of(Motion::Flaps) * holding.wing;
        let mut row = [0.0; Channel::COUNT];
        let mut put = |channel: Channel, value: f64| row[channel as usize] = value as f32;

        put(Channel::Up, still[0]);
        put(Channel::Aft, still[1]);
        put(Channel::NoseUp, still[2]);
        put(Channel::LeadingUp, line(0));
        put(Channel::LeadingAft, line(1));
        put(Channel::LeadingNoseUp, line(2));
        put(Channel::LeadingSquareUp, square(0));
        put(Channel::LeadingSquareAft, square(1));
        put(Channel::LeadingSquareNoseUp, square(2));
        put(Channel::SlipRight, slip.force.x);
        put(Channel::SlipNoseLeft, slip.moment.y);
        put(
            Channel::SlipWingUp,
            slip.moment.z + PLATE_ASIDE * self.span_meters * self.parted(&holding, sine),
        );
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
        put(Channel::PullAft, linear.pull_drag * stick);
        put(Channel::RollRight, roll.force.x);
        put(Channel::RollNoseLeft, roll.moment.y);
        put(Channel::RollWingUp, roll.moment.z);
        put(Channel::YawRight, yaw.force.x);
        put(Channel::YawNoseLeft, yaw.moment.y);
        put(Channel::YawWingUp, yaw.moment.z);
        put(Channel::YawAft, yaw.force.z);
        put(Channel::FlapsUp, flaps.force.y);
        put(Channel::FlapsAft, linear.flap_drag * holding.wing);
        put(Channel::FlapsNoseUp, flaps.moment.x);

        row
    }
}
