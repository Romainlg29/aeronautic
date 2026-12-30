//! Shapes whose areas and parts are known.
use aeronautic_airframe::{Mesh, Triangle};
use aeronautic_hit_map::{Burst, HitMap};
use aeronautic_hit_map_capture::capture::{Scene, capture};
use aeronautic_hit_map_capture::parts::{Extent, Part, Parts};
use glam::Vec3;
use std::f32::consts::{PI, TAU};

fn named(names: [&str; 2]) -> Vec<Part> {
    names.map(|name| Part { name: name.into(), nodes: vec!["*".into()], ..Part::default() }).into()
}

fn parts(list: Vec<Part>) -> Parts {
    let model = aeronautic_airframe::Model::open(concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../apps/docs/public/fighter.glb"
    ))
    .unwrap();

    Parts::new(list, &[&model]).unwrap()
}

/// Each surface is a node of its own, and of the part of its number.
fn scene(surfaces: &[Vec<[Vec3; 3]>]) -> Scene {
    let triangles = surfaces.iter().zip(0..).flat_map(|(surface, node)| {
        surface.iter().map(move |corners| Triangle { corners: *corners, node, material: 0 })
    });

    Scene {
        name: "clean".into(),
        mesh: Mesh { triangles: triangles.collect() },
        parts: (0..surfaces.len() as u8).map(|part| vec![part]).collect(),
    }
}

fn quad([a, b, c, d]: [Vec3; 4]) -> [[Vec3; 3]; 2] {
    [[a, b, c], [a, c, d]]
}

fn sphere(radius: f32) -> Vec<[Vec3; 3]> {
    let at = |ring: usize, turn: usize| {
        let (across, along) = (PI * ring as f32 / 48.0).sin_cos();
        let (up, side) = (TAU * turn as f32 / 96.0).sin_cos();

        Vec3::new(along, across * up, across * side) * radius
    };

    (0..48)
        .flat_map(|ring| (0..96).map(move |turn| (ring, turn)))
        .flat_map(|(ring, turn)| {
            quad([at(ring, turn), at(ring + 1, turn), at(ring + 1, turn + 1), at(ring, turn + 1)])
        })
        .collect()
}

/// Level, `height` up and `half` from its middle to its sides.
fn plate(height: f32, half: f32) -> Vec<[Vec3; 3]> {
    quad(
        [(-1.0, -1.0), (1.0, -1.0), (1.0, 1.0), (-1.0, 1.0)]
            .map(|(x, z)| Vec3::new(x * half, height, z * half)),
    )
    .into()
}

/// A cell is met by its corners first, so what is hit is never smaller than it is, but
/// for the odds of the ways.
fn a_little_larger(found: f64, truth: f64, part: f64) {
    let over = found / truth - 1.0;

    assert!((-0.002..part).contains(&over), "{found}, not {truth}");
}

#[test]
fn a_sphere_is_as_large_from_all_sides() {
    for (cell, part) in [(0.1, 0.1), (0.05, 0.05), (0.025, 0.025)] {
        let bytes = capture(&[scene(&[sphere(2.0)])], &parts(named(["ball", "none"])), cell).unwrap();
        let map = HitMap::parse(&bytes).unwrap();

        for toward in [[1.0, 0.0, 0.0], [0.0, -3.0, 0.0], [0.3, 0.8, -0.5]] {
            let mut areas = [0.0; 2];

            map.exposed_square_meters(0, toward, 20_000, &mut areas);
            println!("{cell} m {toward:?}: {:.4}", areas[0] / (std::f64::consts::PI * 4.0) - 1.0);
            a_little_larger(areas[0], std::f64::consts::PI * 4.0, part);
            assert_eq!(areas[1], 0.0);
        }
    }
}

#[test]
fn a_burst_spreads_over_the_solid_angle() {
    let bytes = capture(&[scene(&[sphere(2.0)])], &parts(named(["ball", "none"])), 0.05).unwrap();
    let map = HitMap::parse(&bytes).unwrap();
    let burst = |at, burst| {
        let mut tally = [0.0; 2];

        map.burst(0, at, &burst, &mut tally);
        tally[0]
    };
    let fine = Burst { rays: 20_000, ..Burst::default() };

    // From the middle all of them hit
    a_little_larger(burst([0.0; 3], fine), 1_000.0, 0.002);
    for away in [2.5f64, 6.0, 40.0] {
        let share = 0.5 * (1.0 - (1.0 - (2.0 / away).powi(2)).sqrt());

        a_little_larger(burst([away * 0.6, 0.0, away * -0.8], fine), 1_000.0 * share, 0.06);
        a_little_larger(burst([0.0, away, 0.0], Burst::default()), 1_000.0 * share, 0.06);
    }
}

#[test]
fn nothing_slips_through_a_slanted_plate() {
    let turn = glam::Quat::from_euler(glam::EulerRot::XYZ, 0.4, 0.3, 0.7);
    let slanted = |half| plate(0.0, half).into_iter().map(|corners| corners.map(|at| turn * at)).collect();
    let bytes = capture(&[scene(&[slanted(3.0)])], &parts(named(["plate", "none"])), 0.1).unwrap();
    let map = HitMap::parse(&bytes).unwrap();

    for at in 0..20_000 {
        let place = |step: f32| (at as f32 * step).fract() * 5.6 - 2.8;
        let through = turn * Vec3::new(place(0.754_877_7), 0.0, place(0.569_840_3));
        let along = turn * Vec3::new(place(0.377), 1.0, place(0.619));
        let [from, to] = [through - along, through + along].map(|at| at.as_dvec3().to_array());
        let hit = map.trace(0, from, to, None).expect("a way through the plate hits it");

        assert!(Vec3::from(hit.position.map(|at| at as f32)).distance(through) < 0.6, "{hit:?}");
    }
}

#[test]
fn what_is_behind_is_found_in_turn() {
    let surfaces = [plate(1.0, 1.0), plate(0.0, 1.0)];
    let mut list = named(["top", "bottom"]);

    list.push(Part {
        name: "tank".into(),
        inside: vec![Extent { least: [-0.5, 0.3, -0.5], greatest: [0.5, 0.7, 0.5] }],
        ..Part::default()
    });
    let bytes = capture(&[scene(&surfaces)], &parts(list), 0.1).unwrap();
    let map = HitMap::parse(&bytes).unwrap();
    let below = [0.1, -5.0, 0.2];
    let mut from = [0.1, 5.0, 0.2];
    let mut beyond = None;
    let mut found = Vec::new();

    while let Some(hit) = map.trace(0, from, below, beyond) {
        found.push((map.part_name(hit.part), (hit.position[1] * 10.0).round() / 10.0));
        (from, beyond) = (hit.position, Some(hit.part));
    }
    assert_eq!(found.iter().map(|(name, _)| *name).collect::<Vec<_>>(), ["top", "tank", "bottom"]);
    assert!(found.iter().zip([1.0, 0.7, 0.0]).all(|((_, at), truth)| (at - truth).abs() < 0.11), "{found:?}");
}

#[test]
fn fragments_go_as_deep_as_they_are_let() {
    let surfaces = [plate(1.0, 1.0), plate(0.0, 1.0)];
    let bytes = capture(&[scene(&surfaces)], &parts(named(["top", "bottom"])), 0.1).unwrap();
    let map = HitMap::parse(&bytes).unwrap();
    let hits = |depth_meters| {
        let mut tally = [0.0; 2];

        map.burst(0, [0.0, 9.0, 0.0], &Burst { depth_meters, ..Burst::default() }, &mut tally);
        tally
    };
    let [stopped, short, through, endless] = [0.0, 0.5, 1.5, f64::INFINITY].map(hits);

    // The bottom one is behind the top one, and as much smaller as it is farther
    assert!(stopped[1] < 0.02 * stopped[0], "{stopped:?}");
    assert_eq!(short, stopped);
    assert!((0.75..0.83).contains(&(through[1] / through[0])), "{through:?}");
    assert_eq!((through[0], through), (stopped[0], endless));
}

#[test]
fn a_mesh_is_cut_by_boxes() {
    let half = |name: &str, least, greatest| Part {
        within: Some(Extent { least: [least, -1.0, -9.0], greatest: [greatest, 1.0, 9.0] }),
        ..named([name, ""]).remove(0)
    };
    let parts = parts(vec![half("left", -9.0, 0.0), half("right", 0.0, 0.5)]);
    let whole = Scene { parts: vec![vec![0, 1]], ..scene(&[plate(0.0, 1.0)]) };
    let bytes = capture(&[whole], &parts, 0.1).unwrap();
    let map = HitMap::parse(&bytes).unwrap();
    let part_at =
        |x: f64| map.trace(0, [x, 1.0, 0.0], [x, -1.0, 0.0], None).map(|hit| map.part_name(hit.part));

    assert_eq!([-0.7, 0.3, 0.8].map(part_at), [Some("left"), Some("right"), Some("airframe")]);
    assert_eq!(part_at(1.3), None);
}
