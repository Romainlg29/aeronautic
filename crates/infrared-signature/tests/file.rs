use aeronautic_infrared_signature::{
    Areas, Band, Contents, Engine, Flying, Heat, InfraredSignature, Look, ParseError, RADIANCES, STEP_KELVIN,
    direction, encode, from_gltf,
};

const MIDDLE: Band = Band { name: "MWIR", least_micrometers: 3.0, greatest_micrometers: 5.0 };
const LONG: Band = Band { name: "LWIR", least_micrometers: 8.0, greatest_micrometers: 12.0 };

const HEAT: Heat = Heat {
    skin_kelvin: 300.0,
    background_kelvin: 250.0,
    engine_kelvin: 750.0,
    exhaust_kelvin: 1_000.0,
    reheat: 0.25,
    pressure_ratio: 0.5,
};

/// A file whose bands shine as many watts as kelvin, times 1 and 2.
fn file(side: usize, is_symmetric: bool, areas: impl Fn(usize, usize, [f32; 3]) -> Areas) -> Vec<u8> {
    let mut all = Vec::new();

    for state in 0..2 {
        for band in 0..2 {
            for mirror in [1.0, -1.0].into_iter().take(if is_symmetric { 1 } else { 2 }) {
                for entry in 0..side * side {
                    let place =
                        [entry % side, entry / side].map(|at| at as f32 / (side - 1) as f32 * 2.0 - 1.0);
                    let [x, y, z] = direction(place);

                    all.push(areas(state, band, [x, y, z * mirror]));
                }
            }
        }
    }
    let radiances =
        [1.0, 2.0].map(|scale| std::array::from_fn::<_, RADIANCES, _>(|at| at as f32 * STEP_KELVIN * scale));

    encode(&Contents {
        side,
        is_symmetric,
        bands: &[MIDDLE, LONG],
        radiances: &radiances,
        states: &["clean", "bay open"],
        areas: &all,
    })
}

fn near(found: f32, truth: f32) {
    // Half a step of the bytes is 3 %
    assert!((found / truth - 1.0).abs() < 0.035, "{found}, not {truth}");
}

#[test]
fn adds_up_its_parts_as_hot_as_they_are() {
    let areas = Areas { skin: 40.0, engine: 0.5, dry_plume: 1.0, reheat_plume: 3.0 };
    let bytes = file(5, true, |_, _, _| areas);
    let jet = InfraredSignature::parse(&bytes).unwrap();
    let Look {
        watts_per_steradian,
        skin_watts_per_steradian,
        engine_watts_per_steradian,
        plume_watts_per_steradian,
    } = jet.look(0, 0, [0.3, 0.2, 0.7], &HEAT);

    near(skin_watts_per_steradian, 40.0 * (300.0 - 250.0));
    near(engine_watts_per_steradian, 0.5 * (750.0 - 250.0));
    near(plume_watts_per_steradian, 1.5 * 0.5 * 1_000.0);
    assert_eq!(
        watts_per_steradian,
        skin_watts_per_steradian + engine_watts_per_steradian + plume_watts_per_steradian
    );
}

#[test]
fn tells_states_and_bands_apart() {
    let bytes = file(5, true, |state, band, _| Areas {
        skin: [[1.0, 10.0], [100.0, 1_000.0]][state][band],
        ..Areas::default()
    });
    let jet = InfraredSignature::parse(&bytes).unwrap();

    assert_eq!(jet.bands().collect::<Vec<_>>(), [MIDDLE, LONG]);
    assert_eq!((jet.band("LWIR"), jet.state("bay open"), jet.band("SWIR")), (Some(1), Some(1), None));
    for (state, band, truth) in [(0, 0, 1.0), (0, 1, 10.0), (1, 0, 100.0), (1, 1, 1_000.0)] {
        near(jet.areas(state, band, [0.2, 0.3, 0.4]).skin, truth);
    }
    assert_eq!([jet.radiance(0, 1_001.0), jet.radiance(1, 1_001.0)], [1_001.0, 2_002.0]);
}

#[test]
fn stops_at_the_ends_of_its_temperatures() {
    let bytes = file(2, true, |_, _, _| Areas::default());
    let jet = InfraredSignature::parse(&bytes).unwrap();

    assert_eq!([jet.radiance(0, -5.0), jet.radiance(0, 9_000.0)], [0.0, 4_096.0]);
}

#[test]
fn tells_left_from_right_when_they_differ() {
    let bytes = file(9, false, |_, _, [_, _, z]| Areas {
        skin: if z >= 0.0 { 1.0 } else { 100.0 },
        ..Areas::default()
    });
    let jet = InfraredSignature::parse(&bytes).unwrap();

    // The left wing of a glTF aircraft is at -x
    near(jet.areas(0, 0, from_gltf([-1.0, 0.0, 0.0])).skin, 1.0);
    near(jet.areas(0, 0, from_gltf([1.0, 0.0, 0.0])).skin, 100.0);
}

#[test]
fn refuses_what_is_no_whole_file() {
    let mut bytes = file(5, true, |_, _, _| Areas::default());
    let error = |bytes: &[u8]| InfraredSignature::parse(bytes).unwrap_err();

    assert_eq!(error(b"glTF"), ParseError::NotInfraredSignature);
    assert_eq!(error(&bytes[..bytes.len() - 1]), ParseError::Length);
    assert_eq!(error(&bytes[..20]), ParseError::Length);
    bytes[4] = 9;
    assert_eq!(error(&bytes), ParseError::Version(9));
}

#[test]
fn is_found_at_twice_the_range_when_four_times_as_bright() {
    let look = Look { watts_per_steradian: 400.0, ..Look::default() };

    assert_eq!(look.detection_range_meters(5_000.0, 100.0), 10_000.0);
}

/// `readInfraredSignature` of `@aeronautic/core` has the same file and the same numbers
/// in its tests.
#[test]
fn reads_to_the_bit_what_the_page_reads() {
    let mut bytes = b"AIRS\x01\0\0\0\x05\0\x02\x01\x02\0\0\0".to_vec();

    bytes.extend_from_slice(b"MWIR\0\0\0\0");
    bytes.extend_from_slice(&3f32.to_le_bytes());
    bytes.extend_from_slice(&5f32.to_le_bytes());
    bytes.extend_from_slice(b"clean\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend_from_slice(b"bay open\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend((0..RADIANCES).flat_map(|at| (at as f32 * at as f32 * 0.37).to_le_bytes()));
    bytes.extend((0..400u32).map(|at| (at * 37 % 256) as u8));

    let jet = InfraredSignature::parse(&bytes).unwrap();
    let bits = |state, toward, mach, throttle| {
        let flying = Flying { mach, air_kelvin: 255.7, pressure_ratio: 0.533, throttle };
        let look = jet.look(state, 0, from_gltf(toward), &flying.heat(&Engine::default()));

        [
            look.watts_per_steradian,
            look.skin_watts_per_steradian,
            look.engine_watts_per_steradian,
            look.plume_watts_per_steradian,
        ]
        .map(f32::to_bits)
    };

    assert_eq!(bits(0, [0.0, 0.0, -1.0], 0.9, 1.0), [1_124_773_072, 0, 1_102_488_076, 1_122_480_413]);
    assert_eq!(
        bits(0, [-3.0, 0.7, -5.0], 1.4, 1.05),
        [1_237_090_598, 1_143_095_958, 1_195_763_945, 1_236_680_086]
    );
    assert_eq!(bits(0, [0.3, -0.2, 0.9], 0.0, 0.3), [1_220_083_016, 0, 1_220_082_884, 1_082_421_284]);
    assert_eq!(
        bits(1, [0.1, 0.8, -0.6], 2.0, 1.1),
        [1_251_872_427, 1_195_539_634, 1_189_693_394, 1_251_713_130]
    );
}
