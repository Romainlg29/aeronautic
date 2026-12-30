//! The docs' own fighter, whose rig has a pilot and sensors.
use aeronautic_airframe::{Frame, Model, State};
use aeronautic_blind_spot_capture::capture::{Settings, capture};
use aeronautic_blind_spot_capture::scene::{Airframe, Scene};
use aeronautic_blind_spot_capture::sensors::{Sensor, sensors_of};
use aeronautic_blind_spots::{BlindSpots, from_gltf};
use glam::Vec3;
use std::collections::BTreeMap;

fn fighter() -> (Vec<Scene>, Vec<Sensor>) {
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/docs/public/fighter.glb");
    let airframe = Airframe {
        model: Model::open(path).unwrap(),
        common: State { play: BTreeMap::from([("ANIM_Gear_Retract".into(), 1.0)]), ..State::default() },
        without_materials: Vec::new(),
        keeps_hidden: false,
        frame: Frame::default(),
    };
    let sensors = sensors_of(&airframe.model);
    let clean = State { name: "clean".into(), ..State::default() };

    (airframe.scenes(&[clean], &sensors).unwrap(), sensors)
}

/// Directions all about, the same each time.
fn directions(count: usize) -> impl Iterator<Item = Vec3> {
    (0..count).map(|at| {
        let at = at as f64;
        let up = 1.0 - 2.0 * (at * 0.754_877_666_246_693).fract();
        let (sin, cos) = (std::f64::consts::TAU * (at * 0.569_840_290_998_053).fract()).sin_cos();
        let level = (1.0 - up * up).sqrt();

        glam::DVec3::new(level * cos, up, level * sin).as_vec3()
    })
}

#[test]
fn reads_as_the_rays_find_it() {
    let (scenes, sensors) = fighter();
    let names: Vec<_> = sensors.iter().map(|sensor| sensor.name.as_str()).collect();

    assert_eq!(names, ["pilot", "das_ir", "irst_eo", "maws_lws", "radar_aesa"]);
    let bytes = capture(&scenes, &["clean"], &names, &Settings { side: 65, rays_across: 4 });
    let jet = BlindSpots::parse(&bytes).unwrap();

    for (sensor, view) in scenes[0].views.iter().enumerate() {
        let wrong = directions(100_000)
            .filter(|along| view.sees(&scenes[0].tree, *along) != jet.sees(0, sensor, along.to_array()))
            .count();

        println!("{}: {:.2} % wrong", names[sensor], wrong as f32 / 1_000.0);
        assert!(wrong < 500, "{}: {wrong} of 100000 are wrong", names[sensor]);
    }
    let sees = |sensor: &str, toward| jet.sees(0, jet.sensor(sensor).unwrap(), from_gltf(toward));

    // Over the nose and up, but not through the floor or the seat
    assert!(sees("pilot", [0.0, 0.0, -1.0]) && sees("pilot", [0.0, 1.0, 0.0]));
    assert!(!sees("pilot", [0.0, -1.0, 0.0]) && !sees("pilot", [0.0, -0.2, 1.0]));
    // Through its radome, ahead only
    assert!(sees("radar_aesa", [0.0, 0.0, -1.0]) && !sees("radar_aesa", [0.0, 0.0, 1.0]));
    // Through its window
    assert!(sees("irst_eo", [0.0, 0.1, -1.0]));
    // Straight down, as only the one under the cockpit does
    assert!(sees("das_ir", [0.0, -1.0, 0.0]));
}
