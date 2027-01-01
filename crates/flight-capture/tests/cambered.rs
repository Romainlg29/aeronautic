//! A swept wing that a wind tunnel has measured twice, flat and then with camber and twist
//! (NACA RM A50A10), and thin wings whose answer is known exactly.
mod sections;
mod shapes;

use aeronautic_flight_capture::{Captured, Settings, Triangle, capture};
use aeronautic_flight_data::Channel;
use glam::DVec3;
use sections::middle_line;
use shapes::{body, wing};

/// The report's lengths are in feet
const FOOT: f64 = 0.3048;
const HALF_SPAN: f64 = 18.0;
const AREA: f64 = 216.0;
const CHORD: f64 = 6.21;
/// Where the line through the quarters of the chords starts
const QUARTER_AT: f64 = 10.09;

/// Its half body and its wing, in feet: swept 45° at the quarter chord, of aspect ratio 6
/// and taper 0.5. `built` is how much of its camber and of its 10° of twist it has.
fn swept([cambered, twisted]: [f64; 2]) -> Captured {
    let round = |aft: f64| {
        let from_end = aft.min(24.42 - aft).min(7.0);
        let radius = 2.5 - (12.0 - (144.0 - (7.0 - from_end).powi(2)).sqrt());

        [radius.max(0.0), radius.max(0.0), 0.0]
    };
    let chord = |out: f64| 8.0 - 4.0 * out / HALF_SPAN;
    let mut triangles: Vec<Triangle> = body(24.42, round);

    for side in [1.0, -1.0] {
        triangles.extend(wing(
            [0.0, HALF_SPAN],
            0.0707,
            |out| [QUARTER_AT + out - chord(out) / 4.0, QUARTER_AT + out + chord(out) * 0.75],
            |at| {
                let along = (at.z - QUARTER_AT - at.x) / chord(at.x) + 0.25;
                let camber = middle_line(along) * std::f64::consts::FRAC_1_SQRT_2;
                let twist = (10_f64.to_radians() * 4.0 * at.x / HALF_SPAN / chord(at.x)).tan();
                let up = chord(at.x) * (cambered * camber + twisted * twist * (along - 0.25));

                DVec3::new(at.x * side, at.y + up, at.z)
            },
        ));
    }

    let triangles: Vec<Triangle> =
        triangles.into_iter().map(|triangle| triangle.map(|corner| corner * FOOT)).collect();
    let centre = DVec3::Z * (QUARTER_AT + 8.0) * FOOT;

    capture(&triangles, &[], &[], Settings { centre_of_mass: centre, sharpness: 0.0, ..Settings::default() })
        .expect("an aircraft")
}

/// Its lift, drag and pitching coefficients.
fn coefficients(captured: &Captured, degrees: f64) -> [f64; 3] {
    let area = AREA * FOOT * FOOT;
    let alpha = degrees.to_radians();
    let row = captured.data.row(0.2, alpha as f32);
    let [up, aft, nose_up] =
        [Channel::Up, Channel::Aft, Channel::NoseUp].map(|channel| f64::from(row[channel as usize]));

    [
        (up * alpha.cos() - aft * alpha.sin()) / area,
        (up * alpha.sin() + aft * alpha.cos()) / area,
        nose_up / area / (CHORD * FOOT),
    ]
}

#[test]
fn feels_its_camber_and_twist_as_the_tunnel_measured() {
    let [flat, built] = [swept([0.0, 0.0]), swept([1.0, 1.0])];
    let [level, up] = [0.0, 5.0].map(|degrees| coefficients(&built, degrees));

    // Its wing turns it nose down with no lift, and its twist takes back what its camber lifts
    assert!((level[0] - 0.02).abs() < 0.02, "it lifts {:.3} level", level[0]);
    assert!((level[2] + 0.015).abs() < 0.01, "it turns {:.3} level", level[2]);
    assert!((0.008..0.018).contains(&level[1]), "it drags {:.4} level", level[1]);
    // The same slope, whatever it is bent to
    let slope = |wing: &Captured| coefficients(wing, 5.0)[0] - coefficients(wing, 0.0)[0];

    assert!((slope(&built) / slope(&flat) - 1.0).abs() < 0.03, "{} {}", slope(&built), slope(&flat));
    assert!(up[0] > 0.3);
}

#[test]
fn lifts_by_its_camber_and_loses_it_by_its_twist() {
    let lift = |built| coefficients(&swept(built), 0.0)[0];
    let (flat, cambered, twisted) = (lift([0.0, 0.0]), lift([1.0, 0.0]), lift([0.0, 1.0]));

    assert!(flat.abs() < 0.005, "{flat}");
    assert!(cambered > 0.15 && twisted < -0.15, "{cambered} {twisted}");
}

/// A thin delta wing on its own, pointed so that it is closed, set `degrees` nose up on the aircraft's axes.
fn delta(degrees: f64) -> Captured {
    let turn = glam::DQuat::from_rotation_x(degrees.to_radians());
    let triangles: Vec<Triangle> = [1.0, -1.0]
        .into_iter()
        .flat_map(|side| {
            wing(
                [0.0, 5.0],
                0.03,
                |out| [out * 1.6 - 4.0, 4.0],
                |at| turn * DVec3::new(at.x * side, at.y, at.z),
            )
        })
        .collect();

    capture(&triangles, &[], &[], Settings { sharpness: 0.0, ..Settings::default() }).expect("a wing")
}

#[test]
fn flies_set_nose_up_as_it_does_pulled_up() {
    let (flat, set) = (delta(0.0), delta(3.0));

    for mach in [0.2, 0.8, 1.5, 2.2] {
        for channel in [Channel::Up, Channel::NoseUp] {
            let at = |wing: &Captured, degrees: f64| {
                f64::from(wing.data.row(mach, degrees.to_radians() as f32)[channel as usize])
            };
            let whole = at(&flat, 3.0).abs();

            for degrees in [-6.0, -3.0, 0.0, 3.0] {
                let (is, wanted) = (at(&set, degrees), at(&flat, degrees + 3.0));

                assert!(
                    (is - wanted).abs() < 0.07 * whole.max(wanted.abs()),
                    "{channel:?} at Mach {mach}: {is} {wanted}"
                );
            }
        }
    }
}
