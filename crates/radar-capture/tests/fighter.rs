//! The whole way, from the docs' fighter to a file. Coarse, for a machine without a GPU.
use aeronautic_airframe::{Frame, Gpu, Model};
use aeronautic_radar_capture::capture::{Settings, capture};
use aeronautic_radar_capture::finished::Finished;
use aeronautic_radar_capture::looks::Sampling;
use aeronautic_radar_capture::states::{Absorber, Airframe, State};
use aeronautic_radar_cross_section::RadarCrossSection;
use std::panic::{AssertUnwindSafe, catch_unwind};

fn fighter(absorbers: Vec<Absorber>) -> Airframe {
    let model = Model::open(concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/docs/public/fighter.glb"));

    Airframe {
        model: model.unwrap(),
        common: State { play: [("ANIM_Gear_Retract".into(), 1.0)].into(), ..State::default() },
        without_materials: Vec::new(),
        absorbers,
        skins: Vec::new(),
        keeps_hidden: false,
        frame: Frame::default(),
    }
}

fn settings() -> Settings {
    Settings {
        bands: vec!["S".parse().unwrap()],
        sampling: Sampling { side: 3, views_across: 1, looks_across: 8 },
        ray_waves: 0.4,
        facet_waves: 4.0,
        bounces: 6,
        both_sides: false,
    }
}

fn file(airframe: &Airframe) -> Vec<u8> {
    let state = State { name: "clean".into(), ..State::default() };

    capture(&Gpu::open().unwrap(), airframe, &[state], &settings(), None, |_, _, _| {}).unwrap()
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

#[test]
fn goes_on_from_the_last_finished_state_to_the_same_file() {
    let folder = std::env::temp_dir().join(format!("radar-capture-stopped-{}", std::process::id()));
    let states = [("clean", 0.0), ("bay open", 1.0)].map(|(name, open)| State {
        name: name.into(),
        play: [("ANIM_Bay_Open".into(), open)].into(),
        ..State::default()
    });
    let (gpu, airframe, settings) = (Gpu::open().unwrap(), fighter(vec![]), settings());
    let run = |finished: Option<&Finished>, stops: bool| {
        let mut heard = Vec::new();
        let bytes = capture(&gpu, &airframe, &states, &settings, finished, |state, done, _| {
            heard.push((state, done));
            assert!(!(stops && state == 1), "the GPU stopped");
        });

        (bytes.unwrap(), heard)
    };
    let finished = Finished::new(&folder, b"tool");

    catch_unwind(AssertUnwindSafe(|| run(Some(&finished), true))).unwrap_err();
    let (resumed, heard) = run(Some(&finished), false);

    assert_eq!(heard[..2], [(0, 9), (1, 1)], "only the second state is measured");
    assert_eq!(resumed, run(None, false).0);
    finished.remove().unwrap();
    assert!(!folder.exists());
}

#[test]
fn measures_both_sides_of_a_state_with_a_wheel_under_one_wing() {
    let wheel = concat!(
        "HP_Wing_R_01=",
        env!("CARGO_MANIFEST_DIR"),
        "/../../apps/docs/public/fighter.glb#GEAR_Main_Tire_L"
    );
    let states = [("clean", vec![]), ("uneven", vec![wheel.parse().unwrap()])].map(|(name, attach)| State {
        name: name.into(),
        attach,
        ..State::default()
    });
    let (gpu, airframe) = (Gpu::open().unwrap(), fighter(vec![]));
    let run = |states: &[State], both_sides| {
        let settings = Settings { both_sides, ..settings() };

        capture(&gpu, &airframe, states, &settings, None, |_, _, _| {}).unwrap()
    };
    let files = [run(&states, false), run(&states[..1], false), run(&states[1..], true)];
    let [both, mirrored, forced] = files.each_ref().map(|bytes| RadarCrossSection::parse(bytes).unwrap());
    let below = [[0.0, -0.5, 1.0], [0.0, -0.5, -1.0]];
    let looks = |file: RadarCrossSection, state| below.map(|toward| file.look(state, 0, toward));

    assert_eq!([both, mirrored, forced].map(|file| file.is_symmetric()), [false, true, false]);
    assert_eq!(looks(both, 0), looks(mirrored, 0));
    assert_eq!(looks(both, 1), looks(forced, 0));
    assert_ne!(looks(both, 1)[0], looks(both, 1)[1]);
}
