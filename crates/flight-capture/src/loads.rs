//! What pushes on an aircraft and turns it, for each thing that it does. Everything is
//! linear in what it does, so one number each is enough.
use crate::spread::Spread;
use aeronautic_flight_data::Lifting;
use glam::DVec3;
use std::ops::{Add, AddAssign, Mul};

/// A push and its turn about the centre of mass, over the air's dynamic pressure: square
/// and cubic metres. x is right, y up and z aft, and turns are about them.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Load {
    pub force: DVec3,
    pub moment: DVec3,
}

impl Load {
    pub fn at(place: DVec3, force: DVec3) -> Self {
        Self { force, moment: place.cross(force) }
    }

    /// What is left once the mirrored half is added, where both halves do the same.
    pub fn both_alike(self) -> Self {
        let Self { force, moment } = self;

        Self {
            force: DVec3::new(0.0, 2.0 * force.y, 2.0 * force.z),
            moment: DVec3::new(2.0 * moment.x, 0.0, 0.0),
        }
    }

    /// And where the left half does the opposite of the right one.
    pub fn both_opposed(self) -> Self {
        let Self { force, moment } = self;

        Self {
            force: DVec3::new(2.0 * force.x, 0.0, 0.0),
            moment: DVec3::new(0.0, 2.0 * moment.y, 2.0 * moment.z),
        }
    }
}

impl Add for Load {
    type Output = Self;

    fn add(self, other: Self) -> Self {
        Self { force: self.force + other.force, moment: self.moment + other.moment }
    }
}

impl AddAssign for Load {
    fn add_assign(&mut self, other: Self) {
        *self = *self + other;
    }
}

impl Mul<f64> for Load {
    type Output = Self;

    fn mul(self, share: f64) -> Self {
        Self { force: self.force * share, moment: self.moment * share }
    }
}

/// What an aircraft may do to the air, each by itself.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Motion {
    /// A radian of angle of attack
    Alpha,
    /// Turning about x, nose up, a radian for each metre flown
    PitchRate,
    /// The stick all the way aft
    Pull,
    /// The flaps all the way down
    Flaps,
    /// The leading-edge flaps all the way down
    Leading,
    /// Nothing at all: what lifts is how the wing is built, its camber and its twist
    Built,
    /// A radian of air from the right
    Beta,
    /// Turning about y, nose left, a radian for each metre flown
    YawRate,
    /// Turning about z, right wing up, a radian for each metre flown
    RollRate,
    /// The stick all the way right
    Roll,
    /// The right pedal all the way
    Yaw,
}

impl Motion {
    /// Those that both halves of the aircraft feel alike.
    pub const ALIKE: [Self; 6] =
        [Self::Alpha, Self::PitchRate, Self::Pull, Self::Flaps, Self::Leading, Self::Built];
    /// Those that they feel opposed.
    pub const OPPOSED: [Self; 5] = [Self::Beta, Self::YawRate, Self::RollRate, Self::Roll, Self::Yaw];

    /// What it lifts as, where a wing's lift is told along its span.
    pub fn lifting(self) -> Option<Lifting> {
        match self {
            Self::Alpha => Some(Lifting::Alpha),
            Self::Leading => Some(Lifting::Leading),
            Self::Pull => Some(Lifting::Pull),
            Self::Flaps => Some(Lifting::Flaps),
            Self::Roll => Some(Lifting::Roll),
            Self::RollRate => Some(Lifting::RollRate),
            Self::Beta => Some(Lifting::Slip),
            Self::PitchRate | Self::Built | Self::YawRate | Self::Yaw => None,
        }
    }

    /// The air that it sends past a place, seen from the centre of mass, over the
    /// airspeed.
    pub fn air(self, place: DVec3) -> DVec3 {
        match self {
            Self::Alpha => DVec3::Y,
            Self::Beta => DVec3::NEG_X,
            Self::PitchRate => -DVec3::X.cross(place),
            Self::YawRate => -DVec3::Y.cross(place),
            Self::RollRate => -DVec3::Z.cross(place),
            Self::Pull | Self::Flaps | Self::Leading | Self::Built | Self::Roll | Self::Yaw => DVec3::ZERO,
        }
    }
}

/// Everything linear about an aircraft at one Mach number.
#[derive(Clone, Copy, Debug, Default)]
pub struct Linear {
    /// By `Motion`
    pub alone: [Load; 11],
    /// What sideslip, yawing and rolling do besides, for each radian of angle of attack
    pub with_alpha: [Load; 11],
    /// What the suction of the leading edges makes of an angle of attack squared, once
    /// it is turned into vortices over them
    pub vortex: Load,
    /// And how much of it pulls forward still, square metres
    pub suction: f64,
    /// The drag of the stick and of the flaps at their ends, as what they turn leans its
    /// own lift back, square metres
    pub pull_drag: f64,
    pub flap_drag: f64,
    pub leading: Edge,
    /// The same for how the wing is built
    pub built: Edge,
    /// How the lift of each leans forward on what the other turns, square metres
    pub built_on_leading: f64,
    /// How differently the leading edges along the wing are built to meet the air: the mean
    /// square of what each feels off their mean, radians squared
    pub built_uneven: f64,
    /// Where along the span all of these lift
    pub spread: Spread,
}

/// What something turned does to the flow round the leading edges.
#[derive(Clone, Copy, Debug, Default)]
pub struct Edge {
    /// The angle of attack that the edges, on the mean, then no longer feel: they are
    /// sucked, and shed vortices, as if it was that much less
    pub eased_radians: f64,
    /// How the lift on what is turned leans forward, for each radian of angle of attack, and by
    /// their own turn, square metres
    pub thrust_for_alpha: f64,
    pub thrust: f64,
}

impl Edge {
    pub fn blend(&self, other: &Self, share: f64) -> Self {
        let between = |one: f64, two: f64| one + (two - one) * share;

        Self {
            eased_radians: between(self.eased_radians, other.eased_radians),
            thrust_for_alpha: between(self.thrust_for_alpha, other.thrust_for_alpha),
            thrust: between(self.thrust, other.thrust),
        }
    }
}

impl Linear {
    pub fn of(&self, motion: Motion) -> Load {
        self.alone[motion as usize]
    }

    /// Part of the way from one to another.
    pub fn blend(&self, other: &Self, share: f64) -> Self {
        let mix = |one: Load, two: Load| one * (1.0 - share) + two * share;
        let between = |one: f64, two: f64| one + (two - one) * share;

        Self {
            alone: std::array::from_fn(|index| mix(self.alone[index], other.alone[index])),
            with_alpha: std::array::from_fn(|index| mix(self.with_alpha[index], other.with_alpha[index])),
            vortex: mix(self.vortex, other.vortex),
            suction: between(self.suction, other.suction),
            spread: self.spread.blend(&other.spread, share),
            pull_drag: between(self.pull_drag, other.pull_drag),
            flap_drag: between(self.flap_drag, other.flap_drag),
            leading: self.leading.blend(&other.leading, share),
            built: self.built.blend(&other.built, share),
            built_on_leading: between(self.built_on_leading, other.built_on_leading),
            built_uneven: between(self.built_uneven, other.built_uneven),
        }
    }
}
