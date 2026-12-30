//! What the wind makes noise on, found on an airliner as plain as it can be.
mod shapes;

use aeronautic_flight_capture::{Change, Hand, Kind, MovingPart, Piece, Settings, Triangle, capture};
use aeronautic_flight_data::AirflowShape;
use glam::DVec3;
use shapes::{body, wing};

const RADIUS: f64 = 1.2;

fn lying(out: [f64; 2], leading: f64, chord: f64) -> Vec<Triangle> {
    [1.0, -1.0]
        .into_iter()
        .flat_map(|side| {
            wing(out, 0.05, |_| [leading, leading + chord], move |at| DVec3::new(at.x * side, at.y, at.z))
        })
        .collect()
}

fn airliner() -> Vec<Triangle> {
    let hull = body(22.0, |aft| {
        let round = RADIUS * (aft / 4.0).min((22.0 - aft) / 5.0).clamp(0.05, 1.0).sqrt();

        [round, round, 0.0]
    });

    [hull, lying([0.0, 10.0], 9.0, 3.0), lying([0.0, 3.5], 19.0, 1.5)].concat()
}

/// A box about a place, for a wheel or a leg.
fn block(middle: [f64; 3], size: [f64; 3]) -> Vec<Triangle> {
    let corner = |bits: usize| {
        let side = |axis: usize| (bits >> axis & 1) as f64 - 0.5;

        DVec3::from(middle) + DVec3::from(size) * DVec3::new(side(0), side(1), side(2))
    };

    [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]
        .into_iter()
        .flat_map(|[one, two, three, four]| [[one, two, three], [one, three, four]])
        .map(|face| face.map(corner))
        .collect()
}

fn piece(name: &str, triangles: Vec<Triangle>) -> Piece {
    Piece { name: name.into(), triangles }
}

/// What of it comes with a change, or is always there.
fn heard(parts: &[MovingPart], changes: &[Change], with: Option<&str>) -> Vec<AirflowShape> {
    let captured = capture(&airliner(), parts, changes, Settings::default()).expect("an aircraft");
    let airflow = captured.data.airflow().expect("what the wind is heard on");
    let of_it = airflow.parts.iter().filter(|part| part.with.as_deref() == with);

    of_it.map(|part| part.shape).collect()
}

fn is_near(found: f32, wanted: f64, share: f64) -> bool {
    (f64::from(found) / wanted - 1.0).abs() < share
}

#[test]
fn hears_the_wing_the_tail_and_the_flaps() {
    let flap = |hand, side: f64| MovingPart {
        kind: Kind::Flap,
        hand,
        throw_radians: 0.7,
        triangles: wing([2.0, 6.0], 0.01, |_| [11.2, 12.0], |at| DVec3::new(at.x * side, at.y, at.z)),
    };
    let found = heard(&[flap(Hand::Right, 1.0), flap(Hand::Left, -1.0)], &[], None);

    let [
        AirflowShape::Surface { area_square_meters: wing, chord_meters: chord, .. },
        AirflowShape::Surface { area_square_meters: tail, chord_meters: tail_chord, lean_radians },
        AirflowShape::Flaps { area_square_meters: flaps, chord_meters: flap_chord, throw_radians },
    ] = found[..]
    else {
        panic!("{found:?}")
    };

    assert!(is_near(wing, 60.0, 0.03) && is_near(chord, 3.0, 0.03), "{found:?}");
    // Of the tailplane, what is out past the body at the wing
    assert!((6.0..7.5).contains(&tail) && is_near(tail_chord, 1.5, 0.1), "{found:?}");
    assert_eq!(lean_radians, 0.0);
    assert!(is_near(flaps, 6.4, 0.03) && is_near(flap_chord, 0.8, 0.03), "{found:?}");
    assert!(is_near(throw_radians, 0.7, 1e-3));
}

#[test]
fn hears_each_leg_by_its_wheels() {
    // Two wheels side by side as one piece, with their rims as another
    let pair = |name: &str, across: f64, aft: f64, size: f64| {
        let wheel = |side: f64| block([across + 0.3 * side, -3.0, aft], [0.3, size, size]);

        piece(name, [wheel(-1.0), wheel(1.0)].concat())
    };
    let gear = Change {
        name: "gear".into(),
        pieces: vec![
            pair("TIRE_L", -3.0, 11.0, 1.0),
            pair("WHEEL_L", -3.0, 11.0, 0.5),
            // A bogie, its two axles apart
            pair("TIRE_R_front", 3.0, 10.4, 1.0),
            pair("TIRE_R_rear", 3.0, 11.6, 1.0),
            piece("LEG_L", block([-3.0, -1.5, 11.0], [0.2, 3.0, 0.2])),
            piece("LEG_R", block([3.0, -1.5, 11.0], [0.2, 3.0, 0.2])),
        ],
        ..Change::default()
    };
    let found = heard(&[], &[gear], Some("gear"));
    let mut wheels: Vec<f32> = Vec::new();

    for shape in &found {
        match *shape {
            AirflowShape::Wheels { count, diameter_meters } => {
                assert!(is_near(diameter_meters, 1.0, 0.03), "{found:?}");
                wheels.push(count);
            }
            // From the axle to the wing's skin, 7.5 cm under its middle
            AirflowShape::Leg { length_meters, .. } => {
                assert!((f64::from(length_meters) - 2.925).abs() < 0.05, "{found:?}")
            }
            _ => panic!("{found:?}"),
        }
    }
    wheels.sort_by(f32::total_cmp);

    assert_eq!(wheels, [2.0, 4.0]);
    assert_eq!(found.len(), 4);
}

#[test]
fn hears_a_bay_by_its_opening() {
    // The belly's skin gone from under the middle of the body, 4 m by 1
    let is_door = |triangle: &Triangle| {
        triangle
            .iter()
            .all(|corner| corner.y < -0.9 && corner.x.abs() < 0.55 && (5.0..9.0).contains(&corner.z))
    };
    let (door, left): (Vec<_>, Vec<_>) = airliner().into_iter().partition(is_door);
    let across = |axis: usize| {
        let along = door.iter().flatten().map(|corner| corner[axis]);

        along.clone().fold(f64::MIN, f64::max) - along.fold(f64::MAX, f64::min)
    };
    let [wide, long] = [across(0), across(2)];
    let bay = Change {
        name: "bay open".into(),
        pieces: vec![piece("DOOR", door.iter().map(|part| part.map(|at| at - DVec3::Y)).collect())],
        left: Some(left),
        ..Change::default()
    };
    let found = heard(&[], &[bay], Some("bay open"));
    let [AirflowShape::Opening { length_meters, width_meters, depth_meters }] = found[..] else {
        panic!("{found:?}")
    };

    assert!(is_near(length_meters, long, 0.03) && is_near(width_meters, wide, 0.05), "{found:?}");
    // With nothing in it, up to the other side's skin
    assert!(is_near(depth_meters, 2.3, 0.05), "{found:?}");
}
