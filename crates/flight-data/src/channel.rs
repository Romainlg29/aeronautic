/// The numbers that a file holds for each Mach number and angle of attack, in its order.
///
/// Each is over the air's dynamic pressure, so an area for a push and a volume for a
/// turn. A push is right, up or aft. A turn is about those, right-handed: nose up, nose
/// left, right wing up.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(usize)]
pub enum Channel {
    /// Flying straight with the stick let go
    Up,
    Aft,
    NoseUp,
    /// For the sine of the sideslip, air from the right
    SlipRight,
    SlipNoseLeft,
    SlipWingUp,
    /// For each radian that it turns nose up a metre flown
    PitchRateUp,
    PitchRateNoseUp,
    /// For each radian that it turns nose left a metre flown
    YawRateRight,
    YawRateNoseLeft,
    YawRateWingUp,
    /// For each radian that it turns right wing up a metre flown
    RollRateRight,
    RollRateNoseLeft,
    RollRateWingUp,
    /// The stick all the way aft
    PullUp,
    PullNoseUp,
    /// The drag of the stick at either end, which goes with its square
    PullAft,
    /// The stick all the way right
    RollRight,
    RollNoseLeft,
    RollWingUp,
    /// The right pedal all the way
    YawRight,
    YawNoseLeft,
    YawWingUp,
    /// The drag of a pedal at either end, which goes with its square
    YawAft,
    /// The flaps all the way down
    FlapsUp,
    FlapsAft,
    FlapsNoseUp,
    /// The leading-edge flaps all the way down
    LeadingUp,
    LeadingAft,
    LeadingNoseUp,
    /// And what goes with the square of how far down they are
    LeadingSquareUp,
    LeadingSquareAft,
    LeadingSquareNoseUp,
}

impl Channel {
    pub const COUNT: usize = Self::LeadingSquareNoseUp as usize + 1;
}
