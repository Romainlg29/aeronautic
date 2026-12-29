//! The docs' fighter, flown by the file that the browser's tests fly it by.
use aeronautic_flight_data::{Air, Controls, FlightData};

const FIGHTER: &[u8] =
    include_bytes!("../../../packages/flight-model/test/fixtures/fighter-version-1.flight");

#[test]
fn is_pushed_as_in_the_browser() {
    let data = FlightData::from_bytes(FIGHTER).unwrap();
    let air = Air {
        density_kilograms_per_cubic_meter: 1.0,
        speed_meters_per_second: 100.0,
        mach: 0.65,
        angle_of_attack_radians: 0.21,
        sideslip_sine: 0.08,
        turn: [0.1, -0.2, 0.6],
    };
    let controls = Controls {
        pitch: 0.4,
        roll: -0.3,
        yaw: 0.7,
        flaps: 0.5,
        airbrake: 1.0,
        gear: 0.5,
        ..Controls::default()
    };
    let push = data.push(&air, &controls);
    let got = [push.force, push.moment].concat().into_iter().map(|value| value.round() as i32);

    // The same numbers are in packages/flight-model/test/captured.test.ts
    assert_eq!(got.collect::<Vec<_>>(), [-16177, 258361, 17955, -27027, -49930, 80952]);
}
