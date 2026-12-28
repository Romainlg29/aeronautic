//! The whole way, from the docs' fighter to a file. Coarse, for a machine without a GPU.
use aeronautic_airframe::{Frame, Gpu, Model};
use aeronautic_radar_capture::capture::{Settings, capture};
use aeronautic_radar_capture::looks::Sampling;
use aeronautic_radar_capture::states::{Absorber, Airframe, State};
use aeronautic_radar_cross_section::RadarCrossSection;

fn fighter(absorbers: Vec<Absorber>) -> Airframe {
    let model = Model::open(concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/docs/public/fighter.glb"));

    Airframe {
        model: model.unwrap(),
        common: State { play: [("ANIM_Gear_Retract".into(), 1.0)].into(), ..State::default() },
        without_materials: Vec::new(),
        absorbers,
        keeps_hidden: false,
        frame: Frame::default(),
    }
}

fn file(airframe: &Airframe) -> Vec<u8> {
    let settings = Settings {
        bands: vec!["S".parse().unwrap()],
        sampling: Sampling { side: 3, views_across: 1, looks_across: 8 },
        ray_waves: 0.4,
        facet_waves: 4.0,
        bounces: 6,
        is_symmetric: true,
    };
    let state = State { name: "clean".into(), ..State::default() };

    capture(&Gpu::open().unwrap(), airframe, &[state], &settings, |_, _, _| {}).unwrap()
}

#[test]
fn is_larger_from_the_side_than_from_ahead_and_smaller_when_it_absorbs() {
    let [metal, absorbing] =
        [vec![], vec![Absorber { pattern: "*".into(), decibels: 10.0 }]].map(|with| file(&fighter(with)));
    let sizes = [&metal, &absorbing].map(|bytes| {
        let jet = RadarCrossSection::parse(bytes).unwrap();

        // The belly, the side and the nose
        [[0.0, -1.0, 0.0], [0.0, 0.0, 1.0], [-1.0, 0.0, 0.0]].map(|to| jet.look(0, 0, to).square_meters)
    });
    let [belly, side, nose] = sizes[0];

    assert!(belly > side && side > nose, "{sizes:?}");
    assert!((0.01..100.0).contains(&nose), "{sizes:?}");
    // One bounce off the belly takes 10 dB. The bytes are 0.5 dB apart
    assert!((9.0..=12.0).contains(&(10.0 * (belly / sizes[1][0]).log10())), "{sizes:?}");
    assert_eq!(metal, file(&fighter(vec![])), "a capture comes out the same each time");
}
