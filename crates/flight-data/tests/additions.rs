//! What the docs' fighter has on or open besides its own shape.
use aeronautic_flight_data::{Addition, Air, Controls, FlightData, Push, Unknown};

const FIGHTER: &[u8] = include_bytes!("../../../packages/flight-model/test/fixtures/fighter.flight");

fn air() -> Air {
    Air {
        density_kilograms_per_cubic_meter: 1.0,
        speed_meters_per_second: 100.0,
        mach: 0.65,
        angle_of_attack_radians: 0.21,
        sideslip_sine: 0.08,
        turn: [0.1, -0.2, 0.6],
    }
}

fn rounded(push: Push) -> Vec<i32> {
    [push.force, push.moment].concat().into_iter().map(|value| value.round() as i32).collect()
}

#[test]
fn is_pushed_as_in_the_browser() {
    let data = FlightData::from_bytes(FIGHTER).unwrap();
    let controls = Controls {
        pitch: 0.4,
        roll: -0.3,
        yaw: 0.7,
        flaps: 0.2,
        airbrake: 1.0,
        gear: 0.5,
        ..Controls::default()
    };
    let carried = data.carrying([("bay open", 1.0), ("gun out", 0.5)]).unwrap();

    // The same numbers are in packages/flight-model/test/captured.test.ts
    assert_eq!(
        rounded(data.push_carrying(&air(), &controls, &carried)),
        [-18771, 248881, 11628, -40007, -48478, 79522]
    );
}

#[test]
fn names_what_it_was_captured_with() {
    let data = FlightData::from_bytes(FIGHTER).unwrap();
    let names: Vec<&str> = data.additions().iter().map(|addition| addition.name.as_str()).collect();

    assert_eq!(names, ["bay open", "gun out"]);
    assert_eq!(data.gear().unwrap().name, "gear");
    assert_eq!(data.carrying([("bomb", 1.0)]), Err(Unknown("bomb".into())));
}

#[test]
fn pulls_and_turns_from_where_it_hangs() {
    let machs = FlightData::from_bytes(FIGHTER).unwrap().machs().len();
    // Two square metres, three metres out on the right wing and one below
    let store = Addition {
        name: "store".into(),
        drag_square_meters: vec![2.0; machs],
        drag_at_meters: [3.0, -1.0, 0.0],
        ..Addition::default()
    };
    let data = FlightData::from_bytes(FIGHTER).unwrap().with_additions(vec![store]);
    let air = Air { angle_of_attack_radians: 0.0, sideslip_sine: 0.0, turn: [0.0; 3], ..air() };
    let clean = data.push(&air, &Controls::default());
    let loaded = data.push_carrying(&air, &Controls::default(), &data.carrying([("store", 1.0)]).unwrap());

    assert!((loaded.force[2] - clean.force[2] - 10_000.0).abs() < 1.0);
    // Nose down, and nose right
    assert!((loaded.moment[0] - clean.moment[0] + 10_000.0).abs() < 1.0);
    assert!((loaded.moment[1] - clean.moment[1] + 30_000.0).abs() < 1.0);
}

#[test]
fn droops_its_leading_edge_by_itself() {
    let data = FlightData::from_bytes(FIGHTER).unwrap();
    let up = Air { angle_of_attack_radians: 0.25, ..air() };
    let held = Controls { leading_edge_flaps: Some(0.0), ..Controls::default() };
    let along = |push: Push| push.force[2] * 0.25_f32.cos() + push.force[1] * 0.25_f32.sin();

    assert_eq!(data.leading_edge_flaps(0.0, 0.0), 0.0);
    assert_eq!(data.leading_edge_flaps(0.0, 1.0), 1.0);
    assert!(along(data.push(&up, &Controls::default())) < along(data.push(&up, &held)));
}
