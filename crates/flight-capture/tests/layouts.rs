//! Aircraft whose wings, tails and fins are not where a fighter has them.
mod shapes;

use aeronautic_flight_capture::{Captured, Fins, Settings, Triangle, capture};
use aeronautic_flight_data::Channel;
use glam::DVec3;
use shapes::{body, wing};
use std::f64::consts::PI;

const LENGTH: f64 = 12.0;

/// Both halves of something flat, `out` to each side, with straight edges, so high.
fn lying(out: [f64; 2], inner: [f64; 2], outer: [f64; 2], height: f64) -> Vec<Triangle> {
    [1.0, -1.0]
        .into_iter()
        .flat_map(|side| {
            wing(out, 0.04, straight(out, inner, outer), move |at| {
                DVec3::new(at.x * side, at.y + height, at.z)
            })
        })
        .collect()
}

/// Fins from one height to another, so far out at the first and leaning out after it.
fn standing(up: [f64; 2], inner: [f64; 2], outer: [f64; 2], out: f64, lean: f64) -> Vec<Triangle> {
    let sides: &[f64] = if out > 0.0 { &[1.0, -1.0] } else { &[1.0] };

    sides
        .iter()
        .flat_map(|side| {
            wing(up, 0.04, straight(up, inner, outer), move |at| {
                DVec3::new(side * (out + (at.x - up[0]).abs() * lean) + at.y, at.x, at.z)
            })
        })
        .collect()
}

fn straight(out: [f64; 2], inner: [f64; 2], outer: [f64; 2]) -> impl Fn(f64) -> [f64; 2] {
    move |at| {
        let share = (at - out[0]) / (out[1] - out[0]);

        [0, 1].map(|edge| inner[edge] + (outer[edge] - inner[edge]) * share)
    }
}

/// A round body with a straight wing in its middle, and whatever else.
fn with(others: &[Vec<Triangle>]) -> Captured {
    let round = |aft: f64| {
        let share: f64 = (aft / 2.0).min((LENGTH - aft) / 4.0).clamp(0.0, 1.0);

        [0.6 * share.sqrt(), 0.6 * share.sqrt(), 0.0]
    };
    let mut triangles = body(LENGTH, round);

    triangles.extend(lying([0.0, 5.0], [4.5, 6.5], [4.5, 6.5], 0.0));
    triangles.extend(others.concat());

    let settings = Settings { centre_of_mass: DVec3::Z * 5.0, ..Settings::default() };

    capture(&triangles, &[], &[], settings).expect("an aircraft")
}

fn of(captured: &Captured, mach: f32, channel: Channel) -> f64 {
    f64::from(captured.data.row(mach, 0.0)[channel as usize])
}

/// How much more it lifts for each radian, square metres.
fn lift(captured: &Captured) -> f64 {
    f64::from(captured.data.row(0.0, 0.0436)[Channel::Up as usize]) / 0.0436
}

fn low_tail() -> Vec<Triangle> {
    lying([0.0, 1.8], [10.6, 11.6], [10.8, 11.6], 0.0)
}

fn fin() -> Vec<Triangle> {
    standing([0.2, 2.2], [9.8, 11.6], [10.8, 11.8], 0.0, 0.0)
}

/// How many of each, and which way they go, the largest first.
fn kinds(fins: &[Fins]) -> Vec<(u32, f64)> {
    fins.iter().map(|fins| (fins.count, fins.up)).collect()
}

fn assert_turns_into_the_wind(captured: &Captured, plain: &Captured) {
    let turned = [captured, plain].map(|each| of(each, 0.3, Channel::SlipNoseLeft));

    assert!(turned[0] < turned[1], "{turned:?}");
}

#[test]
fn finds_one_fin_under_a_t_tail() {
    let low = with(&[fin(), low_tail()]);
    let high = with(&[fin(), lying([0.0, 1.8], [10.8, 11.8], [11.0, 11.8], 2.2)]);

    assert_eq!(kinds(&high.fins), [(1, 1.0)]);
    assert!((high.fins[0].area() / low.fins[0].area() - 1.0).abs() < 0.1, "{:?} {:?}", high.fins, low.fins);

    // Its tail lifts out over the body as it does behind it, and answers the stick
    assert!((lift(&high) / lift(&low) - 1.0).abs() < 0.1);
    assert!(of(&high, 0.3, Channel::PullNoseUp) > 0.8 * of(&low, 0.3, Channel::PullNoseUp));
    // It closes the end of the fin, which then holds on to more of the wind
    assert!(of(&high, 0.3, Channel::SlipRight) < of(&low, 0.3, Channel::SlipRight));

    // The air between the tail and the body is not of the aircraft
    let drags = [&high, &low].map(|each| of(each, 1.4, Channel::Aft));

    assert!((drags[0] / drags[1] - 1.0).abs() < 0.25, "{drags:?}");
    assert!((high.body.cross_section_square_meters / low.body.cross_section_square_meters - 1.0).abs() < 0.1);
}

#[test]
fn finds_every_fin() {
    let plain = with(&[fin(), low_tail()]);
    let hanging = standing([-0.3, -1.2], [9.4, 10.6], [9.9, 10.6], 0.3, 0.3);
    let ventral = with(&[fin(), low_tail(), hanging]);
    let endplates = standing([-0.7, 0.9], [10.7, 11.8], [10.7, 11.8], 1.8, 0.0);
    let three = with(&[fin(), low_tail(), endplates]);
    let winglets = with(&[fin(), low_tail(), standing([0.0, 1.0], [5.0, 6.5], [5.8, 6.5], 5.0, 0.2)]);

    assert_eq!(kinds(&ventral.fins), [(1, 1.0), (2, -1.0)]);
    assert!((ventral.fins[1].cant_radians.tan() - 0.3).abs() < 0.05, "{:?}", ventral.fins);
    assert_eq!(kinds(&three.fins), [(1, 1.0), (2, 1.0)]);
    assert!((three.fins[1].area() - 1.6 * 1.1).abs() < 0.2, "{:?}", three.fins);
    assert_eq!(kinds(&winglets.fins), [(1, 1.0), (2, 1.0)]);

    assert_turns_into_the_wind(&ventral, &plain);
    assert_turns_into_the_wind(&three, &plain);

    for more in [&ventral, &three, &winglets] {
        assert!(of(more, 0.3, Channel::SlipRight) < of(&plain, 0.3, Channel::SlipRight));
        assert!(of(more, 0.3, Channel::YawNoseLeft) < 0.0, "right pedal, nose right");
    }
}

#[test]
fn flies_on_a_v_tail() {
    let bare = with(&[]);
    let captured = with(&[standing([0.2, 1.9], [10.2, 11.6], [10.9, 11.7], 0.2, 1.0)]);

    assert_eq!(kinds(&captured.fins), [(2, 1.0)]);
    assert!((captured.fins[0].cant_radians.to_degrees() - 45.0).abs() < 3.0, "{:?}", captured.fins);
    assert_turns_into_the_wind(&captured, &bare);
    // It is a tailplane too
    let turned = [&captured, &bare].map(captured_turn);

    assert!(turned[0] < turned[1], "{turned:?}");
}

/// How an angle of attack turns the nose up.
fn captured_turn(captured: &Captured) -> f64 {
    f64::from(captured.data.row(0.3, 0.0436)[Channel::NoseUp as usize])
}

#[test]
fn lifts_as_a_biplane_does() {
    let one = with(&[]);
    let two = with(&[lying([0.0, 5.0], [4.5, 6.5], [4.5, 6.5], 2.0)]);
    // Prandtl's biplane: at a fifth of the span apart each sends 0.485 of its own downwash
    // at the other. And a chord apart, by a vortex each, a fifth of what its own does
    let slope = |shared: f64, beside: f64| {
        let flat = 2.0 * PI / (1.0 + beside);

        flat / (1.0 + flat * (1.0 + shared) / (PI * 5.0))
    };
    let theory = 2.0 * slope(0.485, 0.2) / slope(0.0, 0.0);
    let got = lift(&two) / lift(&one);

    assert!((got / theory - 1.0).abs() < 0.05, "{got}, not {theory}");
    assert!(two.fins.is_empty(), "{:?}", two.fins);
    assert!((two.wing.area() / one.wing.area() - 1.0).abs() < 0.02);
}

#[test]
fn keeps_apart_what_overlaps_from_above() {
    let bare = with(&[]);
    let tail = |height: f64, ahead: f64| {
        lying([0.0, 2.5], [6.2 - ahead, 7.6 - ahead], [6.2 - ahead, 7.6 - ahead], height)
    };
    // Close behind the wing and under it, and close ahead and over it, as on a delta
    for (height, ahead) in [(-0.9, 0.0), (0.9, 2.8)] {
        let captured = with(&[tail(height, ahead)]);
        let clear = with(&[tail(height, if ahead > 0.0 { 3.4 } else { -0.6 })]);
        let more = [&captured, &clear].map(|each| lift(each) - lift(&bare));

        assert!((captured.wing.area() / bare.wing.area() - 1.0).abs() < 0.03, "{:?}", captured.wing);
        assert!((more[0] / more[1] - 1.0).abs() < 0.35, "{more:?}");
        assert!(of(&captured, 0.3, Channel::PullNoseUp) > 0.0);
    }
}

#[test]
fn flies_with_a_canard_and_a_tail() {
    let canard = lying([0.0, 1.5], [1.6, 2.6], [2.0, 2.6], 0.0);
    let [tail, both] = [vec![low_tail(), fin()], vec![low_tail(), fin(), canard]].map(|parts| with(&parts));

    assert!(lift(&both) > lift(&tail));
    assert!(captured_turn(&both) > captured_turn(&tail), "a canard turns the nose up");
    // Both answer the stick
    assert!(of(&both, 0.3, Channel::PullNoseUp) > 1.1 * of(&tail, 0.3, Channel::PullNoseUp));
}

#[test]
fn lifts_as_two_wings_faster_than_sound() {
    let mach = 2.0;
    let slope = |captured: &Captured| f64::from(captured.data.row(mach, 0.0436)[Channel::Up as usize]);
    let one = with(&[]);
    // Three metres apart, the shock of a wing passes behind the other
    let two = with(&[lying([0.0, 5.0], [4.5, 6.5], [4.5, 6.5], 3.0)]);
    let three = with(&[-3.0, 3.0].map(|height| lying([0.0, 5.0], [4.5, 6.5], [4.5, 6.5], height)));
    // A wing alone, with nothing through its middle
    let alone = slope(&two) - slope(&one);

    // Ackeret, less what the tips let round them
    let beta = (f64::from(mach) * f64::from(mach) - 1.0).sqrt();
    let theory = 4.0 / beta * (1.0 - 1.0 / (2.0 * beta * 5.0)) * 20.0 * 0.0436;

    assert!((alone / theory - 1.0).abs() < 0.08, "{alone}, not {theory}");
    assert!(((slope(&three) - slope(&two)) / alone - 1.0).abs() < 0.03, "{}", slope(&three));
}

#[test]
fn turns_a_high_tail_and_not_the_body_under_it() {
    let low = with(&[fin(), low_tail()]);
    let high = with(&[fin(), lying([0.0, 1.8], [10.8, 11.8], [11.0, 11.8], 2.2)]);
    let answers = [&high, &low].map(|captured| of(captured, 1.6, Channel::PullNoseUp));

    assert!((answers[0] / answers[1] - 1.0).abs() < 0.15, "{answers:?}");
}

#[test]
fn takes_an_intakes_ramp_for_no_wing() {
    let bare = with(&[]);
    // Under the wing's root, and twice as far out as the body
    let ramp = with(&[lying([0.0, 1.2], [4.8, 6.2], [4.8, 6.2], -0.5)]);

    assert!((lift(&ramp) / lift(&bare) - 1.0).abs() < 0.01, "{} {}", lift(&ramp), lift(&bare));
}
