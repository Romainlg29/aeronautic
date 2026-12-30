//! Shapes whose shadows are known.
use aeronautic_airframe::{Attachment, Bvh, Frame, Model, State};
use aeronautic_blind_spot_capture::capture::{Settings, capture};
use aeronautic_blind_spot_capture::report::Report;
use aeronautic_blind_spot_capture::scene::{Airframe, Eye, Scene, View};
use aeronautic_blind_spot_capture::sensors::{Aperture, Sensor};
use aeronautic_blind_spots::BlindSpots;
use glam::{Vec3, Vec3Swizzles};
use serde_json::json;
use std::f32::consts::TAU;

const SETTINGS: Settings = Settings { side: 129, rays_across: 4 };

fn eye(place: Vec3) -> Eye {
    Eye { place, toward: Vec3::NEG_X, least_cosine: -1.0 }
}

fn scene(triangles: &[[Vec3; 3]], eyes: Vec<Eye>) -> Scene {
    Scene {
        tree: Bvh::new(triangles),
        parts: vec![["PLATE".into(), "Metal".into()]; triangles.len()],
        views: vec![View { eyes, hides: vec![true; triangles.len()] }],
    }
}

/// A round plate square to y.
fn disc(middle: Vec3, radius: f32) -> Vec<[Vec3; 3]> {
    let rim = |at: usize| {
        let (sin, cos) = (TAU * at as f32 / 180.0).sin_cos();

        middle + Vec3::new(cos, 0.0, sin) * radius
    };

    (0..180).map(|at| [middle, rim(at), rim(at + 1)]).collect()
}

/// What a cone about a direction covers of all of them.
fn cone(half_degrees: f32) -> f32 {
    0.5 * (1.0 - half_degrees.to_radians().cos())
}

#[test]
fn hides_the_cone_that_a_disc_covers() {
    for half_degrees in [5.0f32, 30.0, 70.0] {
        let below = scene(
            &disc(Vec3::new(1.0, -2.0, 3.0), 2.0 * half_degrees.to_radians().tan()),
            vec![eye(Vec3::new(1.0, 0.0, 3.0))],
        );
        let report = Report::new(&below, &below.views[0]);

        assert!((report.hidden - cone(half_degrees)).abs() < 2e-3, "{half_degrees}°: {report:?}");
        assert!((report.seen + report.hidden - 1.0).abs() < 1e-3);
        let bytes = capture(&[below], &["clean"], &["eye"], &SETTINGS);
        let file = BlindSpots::parse(&bytes).unwrap();

        assert_eq!(file.sensors().next().unwrap().place_meters, [1.0, 0.0, 3.0]);
        for turn in 0..360 {
            let (sin, cos) = (turn as f32).to_radians().sin_cos();
            let sees = |degrees: f32| {
                let (out, down) = degrees.to_radians().sin_cos();

                file.sees(0, 0, [out * cos, -down, out * sin])
            };

            // Within half a degree of the edge, all round
            assert!(!sees(half_degrees - 0.5) && sees(half_degrees + 0.5), "{half_degrees}° at {turn}°");
        }
    }
}

#[test]
fn sees_as_far_round_as_its_field_of_view() {
    let ahead = Eye { least_cosine: 40f32.to_radians().cos(), ..eye(Vec3::ZERO) };
    // One plate behind it, which hides nothing that it would see
    let plate: Vec<_> =
        disc(Vec3::ZERO, 0.2).iter().map(|corners| corners.map(|at| at.yxz() + Vec3::X)).collect();
    let scene = scene(&plate, vec![ahead]);
    let report = Report::new(&scene, &scene.views[0]);

    assert!((report.seen - cone(40.0)).abs() < 1e-3, "{report:?}");
    assert_eq!(report.hidden, 0.0);
}

#[test]
fn sees_past_a_thin_post_with_two_eyes() {
    // 4 cm across, half a metre ahead
    let half = Vec3::new(0.0, 0.5, 0.02);
    let [a, b] = [Vec3::new(-0.5, half.y, half.z), Vec3::new(-0.5, half.y, -half.z)];
    let post = [[a, b, a - Vec3::Y], [b, b - Vec3::Y, a - Vec3::Y]];
    let left = Vec3::Z * 0.0315;
    let hidden = |eyes| {
        let scene = scene(&post, eyes);

        Report::new(&scene, &scene.views[0]).hidden
    };

    assert!(hidden(vec![eye(Vec3::ZERO)]) > 5e-3);
    assert_eq!(hidden(vec![eye(left), eye(-left)]), 0.0);
}

/// A model of one triangle and a few nodes.
fn glb(nodes: serde_json::Value) -> Vec<u8> {
    let points: Vec<u8> =
        [0f32, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 0.0, 1.0].into_iter().flat_map(f32::to_le_bytes).collect();
    let mut text = json!({
        "asset": { "version": "2.0" },
        "scenes": [{ "nodes": [0] }],
        "nodes": nodes,
        "meshes": [{ "primitives": [{ "attributes": { "POSITION": 0 } }] }],
        "accessors": [{ "bufferView": 0, "componentType": 5126, "count": 3, "type": "VEC3" }],
        "bufferViews": [{ "buffer": 0, "byteLength": points.len() }],
        "buffers": [{ "byteLength": points.len() }],
    })
    .to_string();

    text.extend(std::iter::repeat_n(' ', text.len().next_multiple_of(4) - text.len()));
    let whole = 12 + 8 + text.len() + 8 + points.len();
    let mut bytes = Vec::new();

    for number in [0x4654_6c67, 2, whole as u32, text.len() as u32, 0x4e4f_534a] {
        bytes.extend_from_slice(&number.to_le_bytes());
    }
    bytes.extend_from_slice(text.as_bytes());
    for number in [points.len() as u32, 0x004e_4942] {
        bytes.extend_from_slice(&number.to_le_bytes());
    }
    bytes.extend(points);

    bytes
}

fn looking_from(node: &str, through: &[&str]) -> Sensor {
    Sensor {
        name: "pod".into(),
        from: vec![Aperture {
            node: Some(node.into()),
            offset_meters: [0.0, 0.0, -2.0],
            ..Aperture::default()
        }],
        through: through.iter().map(|name| (*name).into()).collect(),
    }
}

#[test]
fn has_a_pods_sensor_only_where_the_pod_hangs() {
    let pod = std::env::temp_dir().join(format!("blind-spot-pod-{}.glb", std::process::id()));
    let airframe = Airframe {
        model: Model::parse(&glb(json!([
            { "name": "BODY", "mesh": 0, "children": [1] },
            { "name": "HARDPOINT", "translation": [3, 0, 0] },
        ])))
        .unwrap(),
        common: State::default(),
        without_materials: Vec::new(),
        keeps_hidden: false,
        frame: Frame::default(),
    };
    let attach = vec![Attachment { to: "HARDPOINT".into(), model: pod.clone(), node: "POD".into() }];
    let states = [State::default(), State { attach, ..State::default() }];

    std::fs::write(&pod, glb(json!([{ "name": "POD", "mesh": 0 }]))).unwrap();
    let scenes = airframe.scenes(&states, &[looking_from("POD", &["POD"])]);
    let misspelt = airframe.scenes(&states, &[looking_from("PID", &[])]);

    std::fs::remove_file(&pod).unwrap();
    let scenes = scenes.unwrap();

    assert!(scenes[0].views[0].eyes.is_empty());
    // Three metres right and two ahead, in metres aft, up and left
    assert_eq!(scenes[1].views[0].eyes[0].place, Vec3::new(-2.0, 0.0, -3.0));
    assert!(misspelt.err().unwrap().to_string().contains("PID"));
    let bytes = capture(&scenes, &["clean", "pod"], &["pod"], &SETTINGS);
    let file = BlindSpots::parse(&bytes).unwrap();

    assert!(!file.sees(0, 0, [-1.0, 0.0, 0.0]) && file.sees(1, 0, [-1.0, 0.0, 0.0]));
    assert_eq!(file.sensors().next().unwrap().place_meters, [-2.0, 0.0, -3.0]);
}
