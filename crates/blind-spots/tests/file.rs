use aeronautic_blind_spots::{BlindSpots, CLEAR, Contents, ParseError, Sensor, direction, encode, from_gltf};

const PILOT: Sensor = Sensor { name: "pilot", place_meters: [-3.5, 1.0, 0.0] };
const RADAR: Sensor = Sensor { name: "radar", place_meters: [-8.0, 0.0, 0.25] };

/// A file of two states and two sensors, each of which sees what `is_clear` says.
fn file(side: usize, is_clear: impl Fn(usize, usize, [f32; 3]) -> bool) -> Vec<u8> {
    let mut levels = Vec::new();

    for (state, sensor, mirror) in [0, 1]
        .into_iter()
        .flat_map(|state| [(state, 0, 1.0), (state, 0, -1.0), (state, 1, 1.0), (state, 1, -1.0)])
    {
        levels.extend((0..side * side).map(|entry| {
            let place = [entry % side, entry / side].map(|at| at as f32 / (side - 1) as f32 * 2.0 - 1.0);
            let [x, y, z] = direction(place);

            if is_clear(state, sensor, [x, y, z * mirror]) { CLEAR } else { 0 }
        }));
    }

    encode(&Contents { side, sensors: &[PILOT, RADAR], states: &["clean", "gear down"], levels: &levels })
}

#[test]
fn reads_what_was_written() {
    let bytes = file(33, |_, _, [_, y, _]| y > -0.3);
    let jet = BlindSpots::parse(&bytes).unwrap();

    assert_eq!(jet.sensors().collect::<Vec<_>>(), [PILOT, RADAR]);
    assert_eq!(jet.states().collect::<Vec<_>>(), ["clean", "gear down"]);
    assert_eq!((jet.sensor("radar"), jet.state("gear down"), jet.sensor("tail")), (Some(1), Some(1), None));
    for side in [-1.0, 1.0] {
        assert!(jet.sees(0, 0, [-5.0, 0.0, side]));
        assert!(!jet.sees(0, 0, [-5.0, -4.0, side]));
    }
    assert_eq!(jet.clear_fraction(0, 0, [0.0, 7.0, 0.0]), 1.0);
    assert_eq!(jet.clear_fraction(0, 0, [0.0, -7.0, 0.0]), 0.0);
}

#[test]
fn tells_states_sensors_and_sides_apart() {
    for (state, sensor, is_left) in [(0, 0, true), (0, 1, false), (1, 0, false), (1, 1, true)] {
        let bytes = file(5, |s, n, [_, _, z]| (s, n, z >= 0.0) == (state, sensor, is_left));
        let jet = BlindSpots::parse(&bytes).unwrap();

        for (s, n, left) in (0..8).map(|at| (at & 1, at >> 1 & 1, at & 4 == 0)) {
            // The left wing of a glTF aircraft is at -x
            let toward = from_gltf([if left { -1.0 } else { 1.0 }, 0.0, 0.0]);

            assert_eq!(jet.sees(s, n, toward), (s, n, left) == (state, sensor, is_left));
        }
    }
}

#[test]
fn refuses_what_is_no_whole_file() {
    let mut bytes = file(5, |_, _, _| true);
    let error = |bytes: &[u8]| BlindSpots::parse(bytes).unwrap_err();

    assert_eq!(error(b"glTF"), ParseError::NotBlindSpots);
    assert_eq!(error(&bytes[..bytes.len() - 1]), ParseError::Length);
    assert_eq!(error(&bytes[..20]), ParseError::Length);
    bytes[4] = 9;
    assert_eq!(error(&bytes), ParseError::Version(9));
}

/// `readBlindSpots` of `@aeronautic/signatures` has the same file and the same numbers in
/// its tests.
#[test]
fn reads_to_the_bit_what_the_page_reads() {
    let mut bytes = b"ABLD\x01\0\0\0\x05\0\x02\x01\x02\0\0\0".to_vec();

    bytes.extend_from_slice(b"pilot\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend_from_slice(b"clean\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend_from_slice(b"gear down\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend([-3.5f32, 1.0, 0.25].into_iter().flat_map(f32::to_le_bytes));
    bytes.extend((0..50u32).map(|at| (at * 37 % 256) as u8));

    let jet = BlindSpots::parse(&bytes).unwrap();
    let bits = |state, toward| jet.clear_fraction(state, 0, from_gltf(toward)).to_bits();

    assert_eq!(
        [
            bits(0, [0.0, 0.0, -1.0]),
            bits(0, [-3.0, 0.7, -5.0]),
            bits(0, [0.3, -0.2, 0.9]),
            bits(1, [0.1, 0.8, -0.6]),
        ],
        [0, 1_060_086_646, 1_050_413_504, 1_055_647_285]
    );
}
