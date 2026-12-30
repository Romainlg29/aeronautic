use aeronautic_visual_signature::{
    COEFFICIENTS, Contents, Eye, Look, ParseError, Shown, Surroundings, VisualSignature, direction, encode,
    from_gltf,
};

/// A file of two states, by what each shows to a side.
fn file(side: usize, is_symmetric: bool, shown: impl Fn(usize, [f32; 3]) -> Shown) -> Vec<u8> {
    let mut all = Vec::new();

    for state in 0..2 {
        for mirror in [1.0, -1.0].into_iter().take(if is_symmetric { 1 } else { 2 }) {
            for entry in 0..side * side {
                let place = [entry % side, entry / side].map(|at| at as f32 / (side - 1) as f32 * 2.0 - 1.0);
                let [x, y, z] = direction(place);

                all.push(shown(state, [x, y, z * mirror]));
            }
        }
    }

    encode(&Contents { side, is_symmetric, states: &["clean", "gear down"], shown: &all })
}

fn near(found: f64, truth: f64) {
    // Half a step of the bytes is 3 %
    assert!((found / truth - 1.0).abs() < 0.035, "{found}, not {truth}");
}

/// Of a plate that faces up, whichever side it is seen from.
fn plate(square_meters: f32, reflectance: f32) -> Shown {
    let mut returned = [0.0; COEFFICIENTS];

    // The cosine's own shapes
    (returned[0], returned[2], returned[7], returned[8]) = (1.0, 2.0 / 3.0, -0.25, -0.125);

    Shown { square_meters, returned: returned.map(|part| part * reflectance * square_meters) }
}

#[test]
fn lights_a_plate_by_the_sun_and_the_sky() {
    let bytes = file(5, true, |_, _| plate(10.0, 0.5));
    let jet = VisualSignature::parse(&bytes).unwrap();
    let dark = Surroundings { sun_lux: 0.0, sky_nits: 0.0, ground_nits: 0.0, ..Surroundings::default() };
    let candelas = |surroundings: Surroundings| {
        let look = jet.look(0, [0.3, 0.2, 0.7], &surroundings.light());

        look.candelas + look.square_meters * look.background_nits
    };

    // Half of what falls on it, over π. Nine shapes make 6 % too much of a sun overhead
    near(
        candelas(Surroundings { sun_lux: 90_000.0, ..dark }),
        10.0 * 0.5 * 90_000.0 / std::f64::consts::PI * 1.0625,
    );
    near(candelas(Surroundings { sky_nits: 4_000.0, ..dark }), 10.0 * 0.5 * 4_000.0);
    // The sun below, and the ground alone
    assert!(candelas(Surroundings { sun_lux: 90_000.0, to_sun: [0.0, -1.0, 0.0], ..dark }) < 10_000.0);
    assert!(candelas(Surroundings { ground_nits: 4_000.0, ..dark }).abs() < 200.0);
}

#[test]
fn tells_states_and_sides_apart() {
    let bytes = file(9, false, |state, [_, _, z]| {
        plate([[1.0, 5.0], [20.0, 90.0]][state][usize::from(z < 0.0)], 0.3)
    });
    let jet = VisualSignature::parse(&bytes).unwrap();
    let light = Surroundings::default().light();

    assert_eq!((jet.state("gear down"), jet.state("bay open"), jet.is_symmetric()), (Some(1), None, false));
    // The left wing of a glTF aircraft is at -x
    for (state, x, truth) in [(0, -1.0, 1.0), (0, 1.0, 5.0), (1, -1.0, 20.0), (1, 1.0, 90.0)] {
        near(jet.look(state, from_gltf([x, 0.0, 0.0]), &light).square_meters, truth);
    }
}

/// In the sun on its left, a wall that faces left.
#[test]
fn is_in_the_sun_on_one_side_only() {
    let wall = Shown { square_meters: 10.0, returned: [5.0, 0.0, 0.0, 10.0 / 3.0, 0.0, 0.0, 0.0, 0.0, 1.25] };
    let light = Surroundings { to_sun: [0.0, 0.0, 1.0], ..Surroundings::default() }.light();
    // From one side in the file, and from both
    let files = [
        file(5, true, |_, _| wall),
        file(5, false, |_, [_, _, z]| if z < 0.0 { wall.mirrored() } else { wall }),
    ];
    let looks = files.map(|bytes| {
        let jet = VisualSignature::parse(&bytes).unwrap();

        [1.0, -1.0].map(|z| jet.look(0, [0.1, 0.0, z], &light).contrast())
    });

    assert!(looks[0][0] > 1.5 && looks[0][1] < -0.3, "{looks:?}");
    assert_eq!(looks[0], looks[1]);
}

#[test]
fn refuses_what_is_no_whole_file() {
    let mut bytes = file(5, true, |_, _| Shown::default());
    let error = |bytes: &[u8]| VisualSignature::parse(bytes).unwrap_err();

    assert_eq!(error(b"glTF"), ParseError::NotVisualSignature);
    assert_eq!(error(&bytes[..bytes.len() - 1]), ParseError::Length);
    assert_eq!(error(&bytes[..20]), ParseError::Length);
    bytes[4] = 9;
    assert_eq!(error(&bytes), ParseError::Version(9));
}

fn black(square_meters: f64) -> Look {
    Look { square_meters, candelas: -5_000.0 * square_meters, background_nits: 5_000.0 }
}

/// Howell (1957): a DC-3 came into sight of a crew that knew where to look at 17.3 to 23 km. Its
/// 20 to 45 m², its contrast and the visibility are estimates.
#[test]
fn sees_an_airliner_as_far_away_as_a_crew_did() {
    let ranges = [20.0, 45.0].map(|square_meters| {
        let look = Look { candelas: -0.9 * 5_000.0 * square_meters, ..black(square_meters) };

        look.detection_range_meters(&Eye::default())
    });

    assert!(ranges.iter().all(|range| (17_300.0..23_500.0).contains(range)), "{ranges:?}");
}

/// Bush and Conant (1946): lamps that matched an Avenger to the sky let it come from 19 km to 2.7 km.
#[test]
fn loses_an_aircraft_that_matches_the_sky() {
    let eye = Eye::default();
    let matched = Look { candelas: 0.0, ..black(15.0) }.detection_range_meters(&eye);
    let dark = black(15.0).detection_range_meters(&eye);

    assert!(
        (2_000.0..3_500.0).contains(&matched) && (14_000.0..21_000.0).contains(&dark),
        "{matched} {dark}"
    );
}

/// ATC-152, table 4-2: 70 square feet closing at 120 knots in a visibility of 20 nautical miles are
/// found 24 seconds before they meet by 0.5485 of pilots.
#[test]
fn finds_an_aircraft_as_often_as_pilots_did() {
    let eye = Eye { visibility_meters: 20.0 * 1_852.0, ..Eye::default() };
    let metres_per_second = 120.0 * 1_852.0 / 3_600.0;
    let step = 0.1;
    let found: f64 = (240..1_800)
        .map(|at| black(70.0 * 0.092_903).search_rate(&eye, f64::from(at) * step * metres_per_second) * step)
        .sum();

    assert!(((1.0 - (-found).exp()) - 0.5485).abs() < 0.01, "{}", 1.0 - (-found).exp());
}

#[test]
fn sees_less_far_in_haze_and_a_lamp_farther_at_night() {
    let range = |look: Look, visibility_meters| {
        look.detection_range_meters(&Eye { visibility_meters, ..Eye::default() })
    };

    assert!(range(black(40.0), 5_000.0) <= 5_000.0 && range(black(40.0), 0.0) == 0.0);
    // Starlight: the aircraft itself is lost, and a lamp of 100 cd is not
    let night = Look { square_meters: 40.0, candelas: -0.04, background_nits: 1e-3 };

    assert!(range(night, 50_000.0) < 3_000.0, "{}", range(night, 50_000.0));
    assert!(range(Look { candelas: 100.0, ..night }, 50_000.0) > 15_000.0);
}

#[test]
fn is_seen_as_far_as_its_range() {
    for (square_meters, contrast, nits, visibility_meters) in [
        (40.0, -0.9, 5_000.0, 30_000.0),
        (8.0, 0.1, 9_000.0, 80_000.0),
        (90.0, -1.0, 0.01, 1e9),
        (90.0, -1.0, 5_000.0, 800.0),
        (20.0, 400.0, 0.001, 10_000.0),
        (2_000.0, 2.0, 5_000.0, 3_000.0),
    ] {
        let eye = Eye { visibility_meters, ..Eye::default() };
        let look = Look { square_meters, candelas: contrast * square_meters * nits, background_nits: nits };
        let range = look.detection_range_meters(&eye);

        assert!(range > 100.0, "{look:?} {range}");
        assert!(look.is_seen_from(&eye, range * 0.999) && !look.is_seen_from(&eye, range * 1.001), "{range}");
    }
}

/// `readVisualSignature` of `@aeronautic/signatures` has the same file and the same numbers
/// in its tests.
#[test]
fn reads_to_the_bit_what_the_page_reads() {
    let mut bytes = b"AVIS\x01\0\0\0\x05\0\x02\x01\x02\0\0\0VISIBLE\0".to_vec();

    bytes.extend_from_slice(&0.38f32.to_le_bytes());
    bytes.extend_from_slice(&0.78f32.to_le_bytes());
    bytes.extend_from_slice(b"clean\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend_from_slice(b"gear down\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend((0..1_000u32).map(|at| (at * 37 % 256) as u8));

    let jet = VisualSignature::parse(&bytes).unwrap();
    let eye = Eye { visibility_meters: 30_000.0, ..Eye::default() };
    let bits = |state, toward, sun_lux, background_nits| {
        let surroundings = Surroundings {
            to_sun: from_gltf([0.3, 0.8, -0.4]),
            up: from_gltf([0.1, 0.9, 0.2]),
            sun_lux,
            background_nits,
            ..Surroundings::default()
        };
        let look = jet.look(state, from_gltf(toward), &surroundings.light());

        [
            look.square_meters,
            look.candelas,
            look.detection_range_meters(&eye),
            look.search_rate(&eye, 4_000.0),
        ]
        .map(f64::to_bits)
    };

    assert_eq!(
        bits(0, [0.0, 0.0, -1.0], 100_000.0, 5_000.0),
        [0, 4_643_575_012_790_619_081, 4_654_970_824_127_142_665, 4_514_833_496_469_057_170]
    );
    assert_eq!(
        bits(0, [-3.0, 0.7, -5.0], 0.0, 2_000.0),
        [
            4_624_484_260_278_819_909,
            4_691_140_829_006_447_967,
            4_673_170_496_395_892_940,
            4_577_206_199_635_658_447
        ]
    );
    assert_eq!(
        bits(1, [0.3, -0.2, 0.9], 90_000.0, 7_000.0),
        [
            4_619_535_981_642_572_648,
            4_695_403_099_246_869_837,
            4_672_492_327_820_781_575,
            4_572_378_118_945_834_442
        ]
    );
    assert_eq!(
        bits(1, [0.1, 0.8, -0.6], 0.2, 0.001),
        [
            4_633_440_628_223_366_302,
            4_690_824_961_664_037_668,
            4_680_408_094_794_591_544,
            4_586_176_307_421_702_705
        ]
    );
}
