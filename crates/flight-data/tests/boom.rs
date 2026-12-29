//! What an aircraft's sonic boom is worked out from.
use aeronautic_flight_data::{Boom, FlightData, ReadError};

const FIGHTER: &[u8] = include_bytes!("../../../packages/flight-model/test/fixtures/fighter.flight");

fn boom() -> Boom {
    FlightData::from_bytes(FIGHTER).unwrap().boom().unwrap().clone()
}

#[test]
fn is_as_large_as_the_fighter() {
    let boom = boom();
    let below = &boom.cuts[0];
    let largest = below.areas_square_meters.iter().copied().fold(0.0, f32::max);

    // packages/flight-model/test/capturedBoom.test.ts has the same
    assert_eq!(boom.cuts.len(), boom.machs.len() * boom.directions_radians.len());
    assert!((below.length_meters - 17.1).abs() < 0.05, "{}", below.length_meters);
    assert!((largest - 5.0).abs() < 0.05, "{largest}");
}

#[test]
fn is_read_back_and_refused_when_damaged() {
    let data = FlightData::from_bytes(FIGHTER).unwrap();
    let bytes = data.with_boom(boom()).to_bytes();
    let mut damaged = bytes.clone();
    let at = bytes.windows(4).rposition(|tag| tag == b"BOOM").unwrap() + 8;

    damaged[at] += 1;

    assert_eq!(FlightData::from_bytes(&bytes).unwrap().boom(), Some(&boom()));
    assert_eq!(FlightData::from_bytes(&damaged).err(), Some(ReadError::Damaged));
}
