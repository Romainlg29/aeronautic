use aeronautic_radar_cross_section::{
    Band, Contents, Look, ParseError, RadarCrossSection, direction, encode, from_gltf,
};

const X: Band = Band { name: "X", least_gigahertz: 8.0, greatest_gigahertz: 12.0 };
const S: Band = Band { name: "S", least_gigahertz: 2.0, greatest_gigahertz: 4.0 };

/// A file whose entries are what `size` says of the state, band and direction.
fn file(side: usize, is_symmetric: bool, size: impl Fn(usize, usize, [f32; 3]) -> f32) -> Vec<u8> {
    let mut looks = Vec::new();

    for state in 0..2 {
        for band in 0..2 {
            for mirror in [1.0, -1.0].into_iter().take(if is_symmetric { 1 } else { 2 }) {
                for entry in 0..side * side {
                    let place =
                        [entry % side, entry / side].map(|at| at as f32 / (side - 1) as f32 * 2.0 - 1.0);
                    let [x, y, z] = direction(place);

                    looks.push(Look {
                        square_meters: size(state, band, [x, y, z * mirror]),
                        fluctuation: 0.5,
                    });
                }
            }
        }
    }

    encode(&Contents { side, is_symmetric, bands: &[S, X], states: &["clean", "bay open"], looks: &looks })
}

#[test]
fn reads_what_was_written() {
    let bytes = file(33, true, |_, _, [x, _, _]| 2.0 + x);
    let jet = RadarCrossSection::parse(&bytes).unwrap();

    assert_eq!(jet.bands().collect::<Vec<_>>(), [S, X]);
    assert_eq!(jet.states().collect::<Vec<_>>(), ["clean", "bay open"]);
    assert_eq!((jet.band("X"), jet.state("bay open"), jet.band("Ku")), (Some(1), Some(1), None));
    for [x, y, z] in [[-1.0f32, 0.0, 0.0], [1.0, 0.0, 0.0], [0.3, 0.8, -0.5], [-0.7, -0.1, 0.2]] {
        let length = (x * x + y * y + z * z).sqrt();
        let look = jet.look(0, 1, [x * 7.0, y * 7.0, z * 7.0]);
        let truth = 2.0 + x / length;

        // Half a step of the bytes is 6 %
        assert!((look.square_meters / truth - 1.0).abs() < 0.07, "{x} {y} {z}: {look:?}, not {truth}");
        assert_eq!(look.fluctuation, 0.5);
    }
}

#[test]
fn tells_states_and_bands_apart() {
    let bytes = file(5, true, |state, band, _| [[1.0, 10.0], [100.0, 1000.0]][state][band]);
    let jet = RadarCrossSection::parse(&bytes).unwrap();
    let size = |state, band| jet.look(state, band, [0.2, 0.3, 0.4]).square_meters.round();

    assert_eq!([size(0, 0), size(0, 1), size(1, 0), size(1, 1)], [1.0, 10.0, 100.0, 1000.0]);
}

#[test]
fn tells_left_from_right_when_they_differ() {
    let bytes = file(9, false, |_, _, [_, _, z]| if z >= 0.0 { 1.0 } else { 100.0 });
    let jet = RadarCrossSection::parse(&bytes).unwrap();

    // The left wing of a glTF aircraft is at -x
    assert_eq!(jet.look(0, 0, from_gltf([-1.0, 0.0, 0.0])).square_meters.round(), 1.0);
    assert_eq!(jet.look(0, 0, from_gltf([1.0, 0.0, 0.0])).square_meters.round(), 100.0);
}

#[test]
fn does_not_jump_from_one_side_to_the_other() {
    let bytes = file(17, false, |_, _, [x, y, _]| 3.0 + x + y);
    let jet = RadarCrossSection::parse(&bytes).unwrap();
    let [left, right] = [1e-4, -1e-4].map(|z| jet.look(0, 0, [-0.9, 0.2, z]).square_meters);

    assert!((left / right - 1.0).abs() < 1e-3, "{left} {right}");
}

#[test]
fn refuses_what_is_no_whole_file() {
    let mut bytes = file(5, true, |_, _, _| 1.0);
    let error = |bytes: &[u8]| RadarCrossSection::parse(bytes).unwrap_err();

    assert_eq!(error(b"glTF"), ParseError::NotRadarCrossSection);
    assert_eq!(error(&bytes[..bytes.len() - 1]), ParseError::Length);
    assert_eq!(error(&bytes[..20]), ParseError::Length);
    bytes[4] = 9;
    assert_eq!(error(&bytes), ParseError::Version(9));
}

#[test]
fn finds_sixteen_times_the_size_at_twice_the_range() {
    let look = Look { square_meters: 16.0, fluctuation: 1.0 };

    assert_eq!(look.detection_range_meters(20_000.0, 1.0), 40_000.0);
}

#[test]
fn flickers_about_its_mean() {
    // Evenly spaced through a normal distribution, by Box and Muller
    let normals = (0..200).flat_map(|radius| {
        (0..200).map(move |turn| {
            let length = (-2.0 * ((radius as f32 + 0.5) / 200.0).ln()).sqrt();

            length * (std::f32::consts::TAU * turn as f32 / 200.0).cos()
        })
    });

    for fluctuation in [0.0, 0.3, 1.0] {
        let look = Look { square_meters: 2.0, fluctuation };
        let drawn: Vec<f32> = normals.clone().map(|normal| look.flicker(normal)).collect();
        let mean = drawn.iter().sum::<f32>() / drawn.len() as f32;
        let variance = drawn.iter().map(|size| (size - mean).powi(2)).sum::<f32>() / drawn.len() as f32;

        assert!((mean - 2.0).abs() < 0.05, "{fluctuation}: a mean of {mean}");
        assert!((variance / 4.0 - fluctuation).abs() < 0.1, "{fluctuation}: {}", variance / 4.0);
    }
}

/// `readRadarCrossSection` of `@aeronautic/core` has the same file and the same numbers
/// in its tests.
#[test]
fn reads_to_the_bit_what_the_page_reads() {
    let mut bytes = b"ARCS\x01\0\0\0\x05\0\x02\x01\x02\0\0\0".to_vec();

    bytes.extend_from_slice(b"X\0\0\0\0\0\0\0");
    bytes.extend_from_slice(&8f32.to_le_bytes());
    bytes.extend_from_slice(&12f32.to_le_bytes());
    bytes.extend_from_slice(b"clean\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend_from_slice(b"bay open\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0");
    bytes.extend((0..200u32).map(|at| (at * 37 % 256) as u8));

    let jet = RadarCrossSection::parse(&bytes).unwrap();
    let bits = |state, toward| {
        let look = jet.look(state, 0, from_gltf(toward));

        [look.square_meters.to_bits(), look.fluctuation.to_bits()]
    };

    assert_eq!(bits(0, [0.0, 0.0, -1.0]), [897_988_541, 1_058_275_328]);
    assert_eq!(bits(0, [-3.0, 0.7, -5.0]), [1_154_879_611, 1_077_702_947]);
    assert_eq!(bits(0, [0.3, -0.2, 0.9]), [1_202_774_713, 1_065_596_636]);
    assert_eq!(bits(1, [0.1, 0.8, -0.6]), [1_210_982_143, 1_073_796_292]);
}
