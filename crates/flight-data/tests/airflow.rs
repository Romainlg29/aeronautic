//! What the wind makes noise on.
use aeronautic_flight_data::{Airflow, AirflowPart, AirflowShape, FlightData, ReadError};

const FIGHTER: &[u8] = include_bytes!("../../../packages/flight-model/test/fixtures/fighter.flight");

fn airflow() -> Airflow {
    let part = |shape, with: Option<&str>| AirflowPart { shape, with: with.map(Into::into) };

    Airflow {
        parts: vec![
            part(
                AirflowShape::Surface { area_square_meters: 73.0, chord_meters: 5.2, lean_radians: 0.0 },
                None,
            ),
            part(
                AirflowShape::Flaps { area_square_meters: 5.0, chord_meters: 0.8, throw_radians: 0.7 },
                None,
            ),
            part(AirflowShape::Wheels { count: 2.0, diameter_meters: 0.8 }, Some("gear")),
            part(AirflowShape::Leg { length_meters: 1.5, wheel_meters: 0.8 }, Some("gear")),
            part(
                AirflowShape::Opening { length_meters: 4.0, width_meters: 2.0, depth_meters: 0.7 },
                Some("bay open"),
            ),
        ],
    }
}

#[test]
fn is_read_back_with_the_addition_that_each_part_comes_with() {
    let data = FlightData::from_bytes(FIGHTER).unwrap().with_airflow(airflow());

    assert_eq!(FlightData::from_bytes(&data.to_bytes()).unwrap().airflow(), Some(&airflow()));
}

#[test]
fn is_refused_when_damaged() {
    let bytes = FlightData::from_bytes(FIGHTER).unwrap().with_airflow(airflow()).to_bytes();
    let at = bytes.windows(4).rposition(|tag| tag == b"FLOW").unwrap() + 8;

    // An unknown shape, an addition that is not there, and no area
    for (byte, value) in [(0, 9), (2, 99), (7, 0x80)] {
        let mut damaged = bytes.clone();

        damaged[at + byte] = value;
        assert_eq!(FlightData::from_bytes(&damaged).err(), Some(ReadError::Damaged), "byte {byte}");
    }
}

#[test]
fn drops_what_nothing_brings_any_more() {
    let captured = FlightData::from_bytes(FIGHTER).unwrap();
    let always = captured.airflow().unwrap().parts.iter().filter(|part| part.with.is_none()).count();
    let bare = captured.with_additions(Vec::new());
    let read = FlightData::from_bytes(&bare.to_bytes()).unwrap();
    let parts = &read.airflow().unwrap().parts;

    assert!(always > 0);
    assert_eq!(parts.iter().filter(|part| part.with.is_none()).count(), always);
    assert!(parts.iter().all(|part| part.with.as_deref() != Some("bay open")));
}
