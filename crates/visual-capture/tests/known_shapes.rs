//! Shapes whose brightness is known, and the docs' fighter all the way to a file.
use aeronautic_airframe::{Frame, Model, State};
use aeronautic_visual_capture::capture::{Settings, capture};
use aeronautic_visual_capture::skin::{Skin, Surface};
use aeronautic_visual_capture::states::{Airframe, Paint};
use aeronautic_visual_capture::view::Canvas;
use aeronautic_visual_signature::{Eye, Light, Look, Shown, Surroundings, VisualSignature, from_gltf};
use glam::{Vec2, Vec3};
use std::f32::consts::{PI, TAU};
use std::f64;

const REFLECTANCE: f32 = 0.5;
const SETTINGS: Settings = Settings { side: 9, views_across: 1, cell_meters: 0.05, both_sides: false };

fn plate([a, b, c, d]: [Vec3; 4]) -> [Surface; 2] {
    [[a, b, c], [a, c, d]].map(|corners| Surface { corners, reflectance: REFLECTANCE })
}

fn sphere(radius: f32) -> Skin {
    let at = |ring: usize, turn: usize| {
        let (across, along) = (PI * ring as f32 / 48.0).sin_cos();
        let (up, side) = (TAU * turn as f32 / 96.0).sin_cos();

        Vec3::new(along, across * up, across * side) * radius
    };
    let surfaces = (0..48).flat_map(|ring| (0..96).map(move |turn| (ring, turn))).flat_map(|(ring, turn)| {
        plate([at(ring, turn), at(ring + 1, turn), at(ring + 1, turn + 1), at(ring, turn + 1)])
    });

    Skin::new(surfaces.collect())
}

fn look(skin: &Skin, toward: Vec3) -> Shown {
    Canvas::new(0.02).look(skin, toward.normalize(), Vec2::splat(0.3))
}

/// What it sends in some light, in candelas.
fn candelas(shown: &Shown, light: &Light) -> f64 {
    shown.returned.iter().zip(light.coefficients).map(|(part, light)| f64::from(*part) * light).sum()
}

fn sun_only(to_sun: Vec3) -> Light {
    Surroundings {
        to_sun: to_sun.to_array(),
        sun_lux: 100_000.0,
        sky_nits: 0.0,
        ground_nits: 0.0,
        ..Surroundings::default()
    }
    .light()
}

fn close(found: f64, truth: f64, part: f64) {
    assert!((found / truth - 1.0).abs() < part, "{found}, not {truth}");
}

#[test]
fn a_sphere_has_phases_as_the_moon() {
    let shown = look(&sphere(2.0), Vec3::X);

    close(shown.square_meters.into(), f64::consts::PI * 4.0, 0.01);
    // Lambert's sphere, seen at some angle from the sun
    for degrees in [0.0f64, 45.0, 90.0] {
        let (across, along) = degrees.to_radians().sin_cos();
        let light = sun_only(Vec3::new(along as f32, 0.0, across as f32));
        let phase = (across + (f64::consts::PI - degrees.to_radians()) * along) / f64::consts::PI;

        close(candelas(&shown, &light), 2.0 / 3.0 * 0.5 * 100_000.0 * 4.0 * phase, 0.08);
    }
}

#[test]
fn a_sphere_under_an_even_sky_is_as_bright_as_its_paint() {
    let light =
        Surroundings { sun_lux: 0.0, sky_nits: 4_000.0, ground_nits: 4_000.0, ..Surroundings::default() }
            .light();
    let shown = look(&sphere(2.0), Vec3::new(0.3, -0.8, 0.5));

    close(candelas(&shown, &light), 0.5 * 4_000.0 * f64::from(shown.square_meters), 0.01);
}

#[test]
fn a_wall_shades_what_is_behind_it() {
    let wall = |x: f32, half: f32| {
        plate(
            [(-1, -1), (1, -1), (1, 1), (-1, 1)]
                .map(|(y, z)| Vec3::new(x, y as f32, z as f32) * Vec3::new(1.0, half, half)),
        )
    };
    let alone = Skin::new(wall(0.0, 1.0).into());
    let behind = Skin::new([wall(0.0, 1.0), wall(0.2, 5.0)].concat());
    let nearly_along = Vec3::new(0.02, 0.0, 1.0);
    let lit = |skin: &Skin| skin.returned(0, nearly_along)[0];

    close(lit(&alone).into(), 0.5, 1e-6);
    assert!(lit(&behind) < 0.03, "{}", lit(&behind));
    // Its other side sees as much as ever
    close(behind.returned(0, -nearly_along)[0].into(), 0.5, 1e-6);
}

fn fighter(paints: Vec<Paint>) -> Airframe {
    let model = Model::open(concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/docs/public/fighter.glb"));

    Airframe {
        model: model.unwrap(),
        common: State { play: [("ANIM_Gear_Retract".into(), 1.0)].into(), ..State::default() },
        without_materials: vec![],
        paints,
        reflectance: 0.25,
        keeps_hidden: false,
        frame: Frame::default(),
    }
}

fn clean() -> [State; 1] {
    [State { name: "clean".into(), ..State::default() }]
}

#[test]
fn a_fighter_is_seen_farther_from_below_than_from_ahead() {
    let file = || capture(&fighter(vec![]).skins(&clean()).unwrap(), &["clean"], &SETTINGS);
    let bytes = file();
    let jet = VisualSignature::parse(&bytes).unwrap();
    let light = Surroundings::default().light();
    let [nose, side, below, above] = [[0.0, 0.0, -1.0], [-1.0, 0.0, 0.0], [0.0, -1.0, 0.0], [0.0, 1.0, 0.0]]
        .map(|toward| jet.look(0, from_gltf(toward), &light));
    let range = |look: Look| look.detection_range_meters(&Eye::default());

    assert!(
        range(below) > 1.3 * range(side) && range(side) > 1.3 * range(nose),
        "{nose:?} {side:?} {below:?}"
    );
    // Dark against the sky from below, and in the sun from above
    assert!(below.contrast() < -0.4 && above.contrast() > below.contrast() + 0.5, "{below:?} {above:?}");
    assert_eq!(bytes, file(), "a capture comes out the same each time");
}

#[test]
fn a_white_fighter_is_brighter() {
    let paint = |reflectance| vec![Paint { pattern: "Airframe_*".into(), reflectance }];
    let [dark, white] = [0.05, 0.8].map(|reflectance| {
        let bytes = capture(&fighter(paint(reflectance)).skins(&clean()).unwrap(), &["clean"], &SETTINGS);

        VisualSignature::parse(&bytes).unwrap().look(0, [0.0, 1.0, 0.0], &Surroundings::default().light())
    });

    assert!(dark.contrast() < 0.0 && white.contrast() > 1.0, "{dark:?} {white:?}");
    assert_eq!(dark.square_meters, white.square_meters);
}

#[test]
fn says_so_when_a_name_fits_nothing() {
    let paint = Paint { pattern: "Paynt".into(), reflectance: 0.5 };
    let error = fighter(vec![paint]).skins(&clean()).err().unwrap().to_string();

    assert!(error.contains("Paynt"), "{error}");
}
