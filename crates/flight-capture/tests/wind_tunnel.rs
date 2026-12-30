//! Two aircraft that wind tunnels have measured, held to what they measured. Sources and
//! how close it all is: docs/design/flight-capture.md.
mod sections;
mod shapes;

use aeronautic_flight_capture::{Captured, Settings, capture};
use aeronautic_flight_data::{Air, Channel, Controls};
use glam::DVec3;
use sections::middle_line;
use shapes::{body, wing};

/// Straight lines through places and what is there.
fn between<const COUNT: usize>(table: &[(f64, [f64; COUNT])], at: f64) -> [f64; COUNT] {
    let next = table.partition_point(|(place, _)| *place < at).clamp(1, table.len() - 1);
    let ((from, low), (to, high)) = (table[next - 1], table[next]);

    std::array::from_fn(|index| low[index] + (high[index] - low[index]) * (at - from) / (to - from))
}

/// What an aircraft is measured by.
struct Reference {
    area: f64,
    chord: f64,
}

/// Its lift, drag and pitching coefficients.
fn coefficients(captured: &Captured, over: &Reference, mach: f32, degrees: f64) -> [f64; 3] {
    let alpha = degrees.to_radians();
    let row = captured.data.row(mach, alpha as f32);
    let [up, aft, nose_up] =
        [Channel::Up, Channel::Aft, Channel::NoseUp].map(|channel| f64::from(row[channel as usize]));
    let (sine, cosine) = alpha.sin_cos();

    [
        (up * cosine - aft * sine) / over.area,
        (up * sine + aft * cosine) / over.area,
        nose_up / (over.area * over.chord),
    ]
}

fn assert_near(what: &str, got: f64, wanted: f64, off: f64) {
    assert!((got - wanted).abs() <= off, "{what} is {got:.3}, and was measured {wanted:.3}");
}

/// AGARD calibration model B, two metres across its body: a 60° delta on a body of 8.5
/// diameters whose base is blunt.
fn agard_b() -> (Captured, Reference) {
    let diameter = 2.0;
    let nose = |aft: f64| {
        let along = aft / diameter;

        if along < 3.0 { along / 3.0 * (1.0 - along * along / 9.0 + along.powi(3) / 54.0) } else { 0.5 }
    };
    let slope = 3f64.sqrt();
    let apex = 3.634 * diameter;
    let trailing = apex + 2.0 * slope * diameter;
    let mut triangles = body(8.5 * diameter, |aft| [nose(aft) * diameter, nose(aft) * diameter, 0.0]);

    for side in [1.0, -1.0] {
        triangles.extend(wing(
            [0.0, 2.0 * diameter],
            0.04,
            |out| [apex + out * slope, trailing],
            |at| at * DVec3::new(side, 1.0, 1.0),
        ));
    }

    let settings = Settings { centre_of_mass: DVec3::Z * 5.943 * diameter, ..Settings::default() };
    let over = Reference { area: 4.0 * slope * diameter * diameter, chord: 4.0 * slope / 3.0 * diameter };

    (capture(&triangles, &[], &[], settings).expect("an aircraft"), over)
}

/// An F-16's planform, tails and body as plainly as its drawings give them, and its wing's
/// sections and twist: NACA 64A204, and the 3° nose down at the tip that is said of it.
fn f_16() -> (Captured, Reference) {
    let sweep = 40f64.to_radians().tan();
    let sections = [
        (0.0, [0.0, 0.0, -0.1]),
        (0.5, [0.16, 0.17, -0.1]),
        (1.5, [0.36, 0.4, -0.05]),
        (3.0, [0.5, 0.65, 0.1]),
        (4.4, [0.6, 0.85, 0.1]),
        (5.0, [0.7, 1.1, -0.15]),
        (8.0, [0.95, 1.05, -0.15]),
        (10.0, [1.0, 0.9, -0.1]),
        (12.0, [1.0, 0.72, 0.0]),
        (13.3, [0.8, 0.6, 0.0]),
        (14.4, [0.52, 0.52, 0.0]),
    ];
    let strake = [(0.0, [3.8]), (0.5, [3.8]), (1.0, [6.3]), (1.5, [6.89])];
    let tail = [(1.0, [12.0, 14.37]), (2.79, [12.0 + 1.79 * sweep, 12.93 + 1.79 * sweep])];
    let fin = [(0.75, [10.7, 13.5]), (3.29, [13.47, 14.67])];
    let mut triangles = body(14.4, |aft| between(&sections, aft));

    for side in [1.0, -1.0] {
        let mirrored = DVec3::new(side, 1.0, 1.0);

        let built = |at: DVec3| {
            let [leading, chord] = [5.63 + at.x * sweep, 4.97 - at.x * sweep];
            let along = ((at.z - leading) / chord).clamp(0.0, 1.0);
            let twist = 3_f64.to_radians() * ((at.x - 1.37) / 3.2).max(0.0);

            at + DVec3::Y * chord * (middle_line(along) / 4.0 + twist * along)
        };

        triangles.extend(wing(
            [0.0, 4.572],
            0.04,
            |out| {
                let wing = 5.63 + out * sweep;

                [if out < 1.5 { between(&strake, out)[0].min(wing) } else { wing }, 10.6]
            },
            |at| built(at) * mirrored,
        ));
        triangles.extend(wing([0.6, 2.79], 0.04, |out| between(&tail, out), |at| at * mirrored));
        triangles.extend(wing(
            [0.3, 1.1],
            0.04,
            |down| [10.9 + (down - 0.5) * 0.6, 12.4],
            |at| DVec3::new((0.55 + 0.26 * (at.x - 0.5)) * side + at.y, -at.x, at.z),
        ));
    }
    triangles.extend(wing([0.45, 3.29], 0.04, |up| between(&fin, up), |at| DVec3::new(at.y, at.x, at.z)));

    let settings = Settings { centre_of_mass: DVec3::Z * 8.36, ..Settings::default() };

    (capture(&triangles, &[], &[], settings).expect("an aircraft"), Reference { area: 27.87, chord: 3.45 })
}

#[test]
fn flies_as_agard_b_does() {
    let (captured, over) = agard_b();
    // Mach number, degrees, lift, drag less the base's, nose up
    let measured = [
        (0.3, 5.0, 0.226, 0.024, Some(0.046)),
        (0.3, 10.0, 0.479, 0.082, Some(0.103)),
        (0.3, 15.0, 0.71, 0.180, None),
        (0.3, 20.0, 0.95, f64::NAN, None),
        (0.5, 10.0, 0.493, f64::NAN, Some(0.105)),
        (0.5, 15.0, 0.71, 0.189, None),
        (0.8, 5.0, 0.258, 0.028, Some(0.048)),
        (0.8, 10.0, 0.55, 0.098, Some(0.099)),
        (0.9, 10.0, 0.594, 0.107, Some(0.085)),
        (0.9, 15.0, 0.80, 0.219, None),
        (1.4, 5.0, 0.23, f64::NAN, None),
        (1.62, 5.0, 0.21, f64::NAN, Some(0.028)),
        (1.94, 5.0, 0.192, f64::NAN, Some(0.030)),
        (2.0, 5.0, 0.19, f64::NAN, None),
        (2.41, 5.0, 0.165, f64::NAN, Some(0.037)),
    ];

    for (mach, degrees, lift, drag, nose_up) in measured {
        let got = coefficients(&captured, &over, mach, degrees);
        let at = format!("at Mach {mach} and {degrees}°");

        assert_near(&format!("the lift {at}"), got[0], lift, 0.06 * lift + 0.01);

        if !drag.is_nan() {
            assert_near(&format!("the drag {at}"), got[1], drag, 0.18 * drag + 0.005);
        }
        if let Some(nose_up) = nose_up {
            // Past the speed of sound it lifts up to a twelfth of the chord too far aft
            let off = if mach > 1.0 { 0.085 } else { 0.05 };

            assert_near(&format!("the turn {at}"), got[2], nose_up, off * lift);
        }
    }
}

#[test]
fn drags_as_agard_b_does_past_the_speed_of_sound() {
    let (captured, over) = agard_b();
    let drag = |mach| coefficients(&captured, &over, mach, 0.0)[1];

    // Without the suck of its base, in tunnels and in free flight, its skin smooth or rough
    assert!((0.025..0.045).contains(&drag(1.2)), "{}", drag(1.2));

    for (mach, smooth, rough) in [(1.62, 0.026, 0.050), (1.94, 0.024, 0.041), (2.41, 0.024, 0.042)] {
        assert!((smooth * 0.9..rough).contains(&drag(mach)), "{} at Mach {mach}", drag(mach));
    }
}

#[test]
fn flies_as_an_f_16_does_past_its_stall() {
    let (captured, over) = f_16();
    // Degrees, lift and drag, with its leading-edge flaps up, and down from 50 degrees on
    let measured = [
        (10.0, 0.764, 0.125),
        (15.0, 1.106, 0.273),
        (20.0, 1.281, 0.443),
        (25.0, 1.507, 0.672),
        (30.0, 1.646, 0.915),
        (35.0, 1.719, 1.166),
        (40.0, 1.709, 1.392),
        (45.0, 1.583, 1.539),
        (50.0, 1.593, 1.699),
        (60.0, 1.203, 1.855),
        (70.0, 0.826, 1.970),
        (80.0, 0.429, 1.959),
        (90.0, 0.086, 2.140),
    ];

    for (degrees, lift, drag) in measured {
        let got = coefficients(&captured, &over, 0.2, degrees);

        // Too little by 0.1 up to 20 degrees: the tunnel's lifts 0.1 more level than this does
        assert_near(&format!("the lift at {degrees}°"), got[0], lift, 0.19);
        // And so it drags less there, by as much as lifting drags
        assert_near(&format!("the drag at {degrees}°"), got[1], drag, 0.26 * drag);
    }

    // It balances by its centre of mass until it stalls, and square to the wind it noses down
    for (degrees, nose_up, off) in
        [(5.0, -0.013, 0.03), (15.0, 0.032, 0.03), (30.0, -0.087, 0.05), (90.0, -0.618, 0.06)]
    {
        let got = coefficients(&captured, &over, 0.2, degrees)[2];

        assert_near(&format!("the turn at {degrees}°"), got, nose_up, off);
    }
}

/// The span that the F-16's turns are told by, metres.
const SPAN: f64 = 9.144;

#[test]
fn slips_as_an_f_16_does() {
    let (captured, over) = f_16();
    // Degrees up and to the side, then the push left, nose into the wind and wing away
    let measured = [
        (0.0, 4.0, 0.078, 0.0143, 0.0058),
        (0.0, 10.0, 0.216, 0.043, 0.0164),
        (0.0, 20.0, 0.431, 0.076, 0.022),
        (0.0, 30.0, 0.643, 0.107, 0.0234),
        (10.0, 4.0, 0.077, 0.015, 0.0115),
        (10.0, 10.0, 0.215, 0.0425, 0.0278),
        (10.0, 20.0, 0.435, 0.073, 0.0443),
        (10.0, 30.0, 0.618, 0.0925, 0.0498),
        (20.0, 10.0, 0.173, 0.030, 0.044),
        (20.0, 20.0, 0.328, f64::NAN, 0.068),
        (20.0, 30.0, 0.570, 0.067, 0.088),
        (25.0, 10.0, 0.169, 0.026, 0.040),
        (25.0, 20.0, 0.304, 0.024, 0.067),
        (25.0, 30.0, 0.503, 0.055, 0.088),
        // Past here the fin is in the wing's wake, and its yaw is not to be told
        (30.0, 10.0, 0.135, f64::NAN, 0.025),
        (30.0, 20.0, 0.274, f64::NAN, 0.042),
        (30.0, 30.0, 0.419, f64::NAN, 0.100),
        (40.0, 20.0, 0.158, f64::NAN, 0.040),
        (40.0, 30.0, 0.224, f64::NAN, 0.082),
        (60.0, 20.0, f64::NAN, f64::NAN, 0.035),
        (60.0, 30.0, f64::NAN, f64::NAN, 0.061),
    ];

    for (up, aside, left, into_wind, wing_up) in measured {
        let air = Air {
            density_kilograms_per_cubic_meter: 2.0,
            speed_meters_per_second: 1.0,
            mach: 0.2,
            angle_of_attack_radians: f64::to_radians(up) as f32,
            sideslip_sine: f64::to_radians(aside).sin() as f32,
            turn: [0.0; 3],
        };
        let push = captured.data.push(&air, &Controls::default());
        let over_span = |turn: f32| f64::from(turn) / over.area / SPAN;
        let at = format!("at {up}° and {aside}° aside");

        for (what, got, wanted, off) in [
            ("push", -f64::from(push.force[0]) / over.area, left, 0.35 * left),
            ("turn", -over_span(push.moment[1]), into_wind, 0.4 * into_wind),
            // Parted air rolls it from 30 degrees up, which is told to two thirds
            (
                "roll",
                over_span(push.moment[2]),
                wing_up,
                if up < 30.0 { 0.25 } else { 0.65 } * wing_up + 0.008,
            ),
        ] {
            if !wanted.is_nan() {
                assert_near(&format!("the {what} {at}"), got, wanted, off);
            }
        }
    }
}

#[test]
fn damps_and_answers_as_an_f_16_does() {
    let (captured, over) = f_16();
    let rates = [
        (Channel::PitchRateNoseUp, over.chord * over.chord / 2.0, 0.35),
        (Channel::RollRateWingUp, SPAN * SPAN / 2.0, 0.35),
        (Channel::YawRateNoseLeft, SPAN * SPAN / 2.0, 0.4),
        (Channel::PullNoseUp, over.chord, 0.25),
    ];
    // Degrees, damping of a pitching, a roll and a yaw, and what the stick aft turns it by
    let measured = [
        (0.0, [-5.48, -0.345, -0.414, 0.201]),
        (10.0, [-6.02, -0.408, -0.373, 0.228]),
        (20.0, [-5.69, -0.329, -0.55, 0.25]),
        (30.0, [-6.2, -0.23, -0.595, 0.248]),
        (40.0, [-6.6, -0.12, f64::NAN, 0.231]),
        (50.0, [f64::NAN, f64::NAN, f64::NAN, 0.157]),
    ];

    for (degrees, wanted) in measured {
        let row = captured.data.row(0.2, f64::to_radians(degrees) as f32);

        for ((channel, length, off), wanted) in rates.into_iter().zip(wanted) {
            if !wanted.is_nan() {
                let got = f64::from(row[channel as usize]) / over.area / length;

                assert_near(&format!("{channel:?} at {degrees}°"), got, wanted, off * wanted.abs());
            }
        }
    }
}
