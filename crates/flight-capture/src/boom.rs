//! What the aircraft's sonic boom is worked out from: its volume and its lift along it, as
//! the sound that leaves for one side of it adds them up.
use crate::body::{Inlet, Sections};
use crate::capture::at_once;
use crate::supersonic::Pushed;
use crate::view::View;
use aeronautic_flight_data::{Boom, Cut};

/// The lift is worked out from the first on, and little changes past the last.
const MACHS: [f64; 4] = [1.2, 1.6, 2.2, 3.0];
/// Degrees round from straight down.
const DIRECTIONS: [f64; 5] = [0.0, 45.0, 90.0, 135.0, 180.0];

/// Cuts the aircraft for each Mach number and direction. `lift` is where a wing at a small
/// angle carries what it lifts, at a Mach number.
pub fn measure(whole: &View, inlet: Inlet, lift: impl Fn(f64) -> Vec<Pushed> + Sync) -> Boom {
    let lifts = at_once(&MACHS, |&mach| lift(mach));
    let each: Vec<(f64, &[Pushed], f64)> = MACHS
        .iter()
        .zip(&lifts)
        .flat_map(|(&mach, lift)| DIRECTIONS.map(|degrees| (mach, lift.as_slice(), degrees)))
        .collect();

    Boom {
        machs: MACHS.map(|mach| mach as f32).to_vec(),
        directions_radians: DIRECTIONS.map(|degrees| degrees.to_radians() as f32).to_vec(),
        cuts: at_once(&each, |(mach, lift, degrees)| cut(whole, inlet, lift, *mach, degrees.to_radians())),
    }
}

fn cut(whole: &View, inlet: Inlet, lift: &[Pushed], mach: f64, direction_radians: f64) -> Cut {
    let beta = (mach * mach - 1.0).sqrt();
    let (sine, cosine) = direction_radians.sin_cos();
    // What is nearer to the listener is heard as if it were further ahead
    let lean = [-beta * cosine, beta * sine];
    let mut sections = Sections::cut(whole, lean);

    // One side of an inlet is heard before the other
    sections.let_through(inlet, 2.0 * (1.0 + beta) * inlet.area_square_meters.sqrt());

    let pushes = lift.iter().map(|push| {
        let [aft, right] = push.at;
        let up = whole.frame.pixel(aft, right).filter(|&pixel| whole.is_hit(pixel));
        let up = up.map_or(0.0, |pixel| whole.middle(pixel));

        (aft - lean[0] * up - lean[1] * right, push.up)
    });

    Cut {
        length_meters: sections.length() as f32,
        lift_shares: narrowed(&sections.shares_ahead(pushes)),
        areas_square_meters: narrowed(&sections.at_places()),
    }
}

fn narrowed(values: &[f64]) -> Vec<f32> {
    values.iter().map(|&value| value as f32).collect()
}
