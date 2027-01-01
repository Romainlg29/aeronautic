//! Shapes whose brightness is known, and the docs' fighter all the way to a file.
use aeronautic_airframe::{Frame, Model, State};
use aeronautic_infrared_capture::bands::CaptureBand;
use aeronautic_infrared_capture::capture::{Settings, capture};
use aeronautic_infrared_capture::nozzle::Nozzle;
use aeronautic_infrared_capture::plume::{Exhaust, Plume};
use aeronautic_infrared_capture::states::{Airframe, Emitter};
use aeronautic_infrared_capture::view::{Canvas, Scene, Surface};
use aeronautic_infrared_signature::{Engine, Flying, InfraredSignature, from_gltf};
use glam::{Vec2, Vec3};
use std::f32::consts::{PI, TAU};

const EXHAUSTS: [Exhaust; 2] =
    [Exhaust { kelvin: 750.0, mach: 1.0 }, Exhaust { kelvin: 1_500.0, mach: 1.45 }];

fn plate([a, b, c, d]: [Vec3; 4]) -> [Surface; 2] {
    [[a, b, c], [a, c, d]].map(|corners| Surface { corners, emissivity: 0.8 })
}

fn sphere(radius: f32) -> Vec<Surface> {
    let at = |ring: usize, turn: usize| {
        let (across, along) = (PI * ring as f32 / 48.0).sin_cos();
        let (up, side) = (TAU * turn as f32 / 96.0).sin_cos();

        Vec3::new(along, across * up, across * side) * radius
    };

    (0..48)
        .flat_map(|ring| (0..96).map(move |turn| (ring, turn)))
        .flat_map(|(ring, turn)| {
            plate([at(ring, turn), at(ring + 1, turn), at(ring + 1, turn + 1), at(ring, turn + 1)])
        })
        .collect()
}

/// A wall square to the flight, with a nozzle in the middle of its back.
fn wall_with_nozzle(half: f32) -> Scene {
    let nozzle = Nozzle { place: Vec3::X * 0.01, radius_meters: 0.5 };
    let bands = CaptureBand::all();

    Scene {
        surfaces: plate(
            [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)].map(|(y, z)| Vec3::new(0.0, y, z) * half),
        )
        .into(),
        nozzles: vec![nozzle],
        plumes: vec![EXHAUSTS.map(|exhaust| Plume::new(exhaust, 0.5, &bands))],
    }
}

fn close(found: f32, truth: f32, part: f32) {
    assert!((found / truth - 1.0).abs() < part, "{found}, not {truth}");
}

#[test]
fn a_sphere_shines_alike_from_all_sides() {
    let scene = Scene { surfaces: sphere(2.0), nozzles: vec![], plumes: vec![] };
    let mut canvas = Canvas::new(0.04, 3);

    for toward in [Vec3::X, Vec3::NEG_Y, Vec3::new(0.3, 0.8, -0.5).normalize()] {
        close(canvas.look(&scene, toward, Vec2::splat(0.3)).skin, 0.8 * PI * 4.0, 0.005);
    }
}

#[test]
fn a_nozzle_shines_by_the_cosine_and_only_aft() {
    let scene = wall_with_nozzle(2.0);
    let mut canvas = Canvas::new(0.02, 3);
    let mut engine =
        |degrees: f32| canvas.look(&scene, Vec3::from(from_aft(degrees)), Vec2::splat(0.4)).engine;
    let whole = 0.95 * PI * 0.25;

    // A rim of 24 corners is 1 % smaller than a circle
    close(engine(0.0), whole, 0.02);
    close(engine(60.0), whole * 0.5, 0.03);
    assert_eq!(engine(120.0), 0.0);
}

/// So many degrees off the tail, to the left.
fn from_aft(degrees: f32) -> [f32; 3] {
    let (z, x) = degrees.to_radians().sin_cos();

    [x, 0.0, z]
}

#[test]
fn a_wall_hides_the_plume_behind_it() {
    let mut canvas = Canvas::new(0.05, 3);
    let mut from_ahead = |half| canvas.look(&wall_with_nozzle(half), Vec3::NEG_X, Vec2::splat(0.5)).plumes[1];

    assert_eq!(from_ahead(20.0), [0.0; 2]);
    assert!(from_ahead(0.1)[1] > 0.02);
}

#[test]
fn a_thin_plume_shines_nearly_alike_from_all_sides() {
    // What each part of a thin gas shines goes everywhere, and only its own depth dims it
    let scene = wall_with_nozzle(0.1);
    let mut canvas = Canvas::new(0.05, 3);
    let mut short =
        |degrees: f32| canvas.look(&scene, Vec3::from(from_aft(degrees)), Vec2::splat(0.5)).plumes[0][1];
    let side = short(90.0);

    close(short(45.0), side, 0.05);
    close(short(135.0), side, 0.05);
}

fn fighter(emitters: Vec<Emitter>) -> Airframe {
    let model = Model::open(concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/docs/public/fighter.glb"));

    Airframe {
        model: model.unwrap(),
        common: State { play: [("ANIM_Gear_Retract".into(), 1.0)].into(), ..State::default() },
        without_materials: vec![],
        emitters,
        emissivity: 0.9,
        keeps_hidden: false,
        frame: Frame::default(),
        engines: vec![],
        nozzle_radius_meters: None,
        exhausts: EXHAUSTS,
    }
}

#[test]
fn a_fighter_is_brightest_from_behind_and_far_more_so_on_reheat() {
    let settings = Settings {
        bands: CaptureBand::all(),
        side: 9,
        views_across: 1,
        cell_meters: 0.05,
        both_sides: false,
    };
    let states = [State { name: "clean".into(), ..State::default() }];
    let file = || capture(&fighter(vec![]).scenes(&states, &settings.bands).unwrap(), &["clean"], &settings);
    let bytes = file();
    let jet = InfraredSignature::parse(&bytes).unwrap();
    let middle = jet.band("MWIR").unwrap();
    let shines = |throttle, toward| {
        let flying = Flying { mach: 0.9, air_kelvin: 255.7, pressure_ratio: 0.533, throttle };

        jet.look(0, middle, from_gltf(toward), &flying.heat(&Engine::default())).watts_per_steradian
    };
    let [nose, side, tail] = [[0.0, 0.0, -1.0], [-1.0, 0.0, 0.0], [0.0, 0.0, 1.0]];

    assert!(shines(1.0, tail) > 3.0 * shines(1.0, side) && shines(1.0, side) > 5.0 * shines(1.0, nose));
    assert!(shines(1.1, side) > 8.0 * shines(1.0, side));
    assert_eq!(bytes, file(), "a capture comes out the same each time");
}

#[test]
fn measures_both_sides_of_a_state_with_a_wheel_under_one_wing() {
    let settings = Settings {
        bands: vec!["MWIR".parse().unwrap()],
        side: 5,
        views_across: 1,
        cell_meters: 0.05,
        both_sides: false,
    };
    let wheel = concat!(
        "HP_Wing_R_01=",
        env!("CARGO_MANIFEST_DIR"),
        "/../../apps/docs/public/fighter.glb#GEAR_Main_Tire_L"
    );
    let states = [vec![], vec![wheel.parse().unwrap()]].map(|attach| State { attach, ..State::default() });
    let scenes = fighter(vec![]).scenes(&states, &settings.bands).unwrap();
    let [clean, uneven] = [&scenes[..1], &scenes[1..]];
    let both = capture(&scenes, &["clean", "uneven"], &settings);
    let mirrored = capture(clean, &["clean"], &settings);
    let forced = capture(uneven, &["uneven"], &Settings { both_sides: true, ..settings });
    let [both, mirrored, forced] =
        [&both, &mirrored, &forced].map(|bytes| InfraredSignature::parse(bytes).unwrap());
    let heat = Flying { mach: 0.9, air_kelvin: 255.7, pressure_ratio: 0.533, throttle: 1.0 }
        .heat(&Engine::default());

    assert_eq!([both, mirrored, forced].map(|file| file.is_symmetric()), [false, true, false]);
    let below = [[0.0, -0.5, 1.0], [0.0, -0.5, -1.0]];
    let looks = |file: InfraredSignature, state| below.map(|toward| file.look(state, 0, toward, &heat));

    assert_eq!(looks(both, 0), looks(mirrored, 0));
    assert_eq!(looks(both, 1), looks(forced, 0));
    assert_ne!(looks(both, 1)[0], looks(both, 1)[1]);
}

#[test]
fn tells_an_engine_without_its_twin() {
    let scenes = |engines: &[&str]| {
        let engines = engines.iter().map(|engine| engine.to_string()).collect();

        Airframe { engines, ..fighter(vec![]) }.scenes(&[State::default()], &CaptureBand::all()).unwrap()
    };

    assert!(scenes(&["FX_Exhaust_L", "FX_Exhaust_R"])[0].is_even());
    assert!(!scenes(&["FX_Exhaust_L"])[0].is_even());
}

#[test]
fn says_so_when_a_name_fits_nothing() {
    let wrong = |airframe: Airframe| {
        airframe.scenes(&[State::default()], &CaptureBand::all()).err().unwrap().to_string()
    };
    let emitter = Emitter { pattern: "Paynt".into(), emissivity: 0.5 };

    assert!(wrong(fighter(vec![emitter])).contains("Paynt"));
    assert!(wrong(Airframe { engines: vec!["Tail".into()], ..fighter(vec![]) }).contains("Tail"));
}
