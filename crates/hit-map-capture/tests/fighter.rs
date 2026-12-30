//! The docs' fighter, against its own triangles.
use aeronautic_airframe::{Bvh, Model, Selection, State, read_states};
use aeronautic_hit_map::{Burst, HitMap};
use aeronautic_hit_map_capture::capture::{Scene, capture};
use aeronautic_hit_map_capture::parts::{Parts, read_parts};
use glam::Vec3;
use std::path::Path;

const CELL: f32 = 0.1;

fn fighter() -> (Vec<Scene>, Parts) {
    let folder = Path::new(env!("CARGO_MANIFEST_DIR"));
    let model = Model::open(folder.join("../../apps/docs/public/fighter.glb")).unwrap();
    let states: Vec<State> = read_states(&folder.join("tests/fighter-states.json")).unwrap();
    let parts = Parts::new(read_parts(&folder.join("tests/fighter-parts.json")).unwrap(), &[&model]).unwrap();
    let selection = Selection::everything().without_hidden(&model);
    let scenes = states
        .iter()
        .map(|state| {
            let (model, pose) = model.in_states(&[state]).unwrap();

            Scene::new(&state.name, &model, &pose, &selection, &parts)
        })
        .collect();

    (scenes, parts)
}

/// Numbers from 0 to 1, the same each time.
fn numbers() -> impl FnMut() -> f32 {
    let mut seed = 1u32;

    move || {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        (seed >> 8) as f32 / (1 << 24) as f32
    }
}

/// Of the ways that hit a triangle: how many hit the same part on the map, how many as far
/// along to two cells, and how many miss it. Then those that only hit on the map, over them.
fn compare(cell: f32) -> [f64; 4] {
    let (scenes, parts) = fighter();
    let bytes = capture(&scenes, &parts, cell).unwrap();
    let map = HitMap::parse(&bytes).unwrap();
    let scene = &scenes[0];
    let triangles: Vec<_> = scene.mesh.triangles.iter().map(|triangle| triangle.corners).collect();
    let walls = Bvh::new(&triangles);
    let (least, greatest) = scene.mesh.bounds();
    let mut next = numbers();
    let mut place = || {
        let part = Vec3::new(next(), next(), next());

        (least + (greatest - least) * part, Vec3::new(next(), next(), next()) - 0.5)
    };
    let (mut hits, mut misses, mut ghosts, mut same, mut near) = (0, 0, 0, 0, 0);

    for _ in 0..40_000 {
        let (through, along) = place();
        let along = along.normalize() * 30.0;
        let (from, to) = (through - along, through + along);
        let exact = walls.trace(from, to - from, 1.0);
        let found = map.trace(0, from.as_dvec3().to_array(), to.as_dvec3().to_array(), None);

        match (exact, found) {
            (Some(exact), Some(found)) => {
                let triangle = &scene.mesh.triangles[exact.triangle as usize];
                let part = parts.at(&scene.parts[triangle.node as usize], Vec3::ZERO);
                let off = (f64::from(exact.distance) - found.fraction).abs() * 60.0;

                hits += 1;
                same += u32::from(usize::from(part) == found.part);
                near += u32::from(off < 2.0 * f64::from(cell));
            }
            (Some(_), None) => misses += 1,
            (None, Some(_)) => ghosts += 1,
            (None, None) => {}
        }
    }
    let shares = [same, near, misses, ghosts].map(|of| f64::from(of) / f64::from(hits));

    println!("{cell} m: {shares:.3?} of {hits}");
    shares
}

#[test]
fn hits_what_its_triangles_do() {
    let [same, near, misses, ghosts] = compare(CELL);

    assert!(same > 0.95 && near > 0.85, "{same} {near}");
    assert!(misses < 0.002 && ghosts < 0.06, "{misses} {ghosts}");
}

#[test]
fn hits_it_closer_with_smaller_cells() {
    let [same, near, misses, ghosts] = compare(CELL / 2.0);

    assert!(same > 0.97 && near > 0.85, "{same} {near}");
    assert!(misses < 0.002 && ghosts < 0.03, "{misses} {ghosts}");
}

#[test]
fn finds_the_systems_behind_the_skin() {
    let (scenes, parts) = fighter();
    let bytes = capture(&scenes, &parts, CELL).unwrap();
    let map = HitMap::parse(&bytes).unwrap();
    let part = |name| map.part(name).unwrap();
    let names = |from, to| {
        let first = map.trace(0, from, to, None).unwrap();
        let behind = map.trace(0, first.position, to, Some(first.part)).unwrap();

        (map.part_name(first.part), map.part_name(behind.part))
    };

    // From above, onto the left engine and the tank between the intakes
    assert_eq!(names([-0.75, 9.0, 3.7], [-0.75, 0.0, 3.7]), ("body", "left engine"));
    assert_eq!(names([0.3, 9.0, 0.5], [0.3, 0.0, 0.5]), ("body", "fuel tank"));
    assert_eq!(names([0.0, -0.2, -20.0], [0.0, -0.2, 0.0]), ("nose", "radar"));

    let mut from_below = vec![0.0; map.parts().len()];
    let mut gear_down = from_below.clone();
    let mut above_left_wing = from_below.clone();

    map.exposed_square_meters(0, [0.0, -1.0, 0.0], 4_000, &mut from_below);
    map.exposed_square_meters(1, [0.0, -1.0, 0.0], 4_000, &mut gear_down);
    map.burst(0, [-5.0, 3.0, 2.0], &Burst::default(), &mut above_left_wing);
    assert_eq!(from_below[part("fuel tank")], 0.0);
    assert!(gear_down[part("landing gear")] > from_below[part("landing gear")] + 0.2);
    assert!(above_left_wing[part("left wing")] > 10.0 * above_left_wing[part("right wing")]);

    // The tank is a box within the body: only what goes through reaches it
    let [skin, inside] = [0.0, 1.0].map(|depth_meters| {
        let mut tally = vec![0.0; map.parts().len()];

        map.burst(0, [0.0, 4.0, 0.0], &Burst { depth_meters, ..Burst::default() }, &mut tally);
        tally
    });

    assert_eq!(skin[part("fuel tank")], 0.0);
    assert!(inside[part("fuel tank")] > 5.0, "{}", inside[part("fuel tank")]);
    assert!(skin.iter().zip(&inside).all(|(skin, inside)| inside >= skin));
}

#[test]
fn stays_small() {
    let (scenes, parts) = fighter();
    let both = capture(&scenes, &parts, CELL).unwrap().len();
    let clean = capture(&scenes[..1], &parts, CELL).unwrap().len();

    println!("{clean} bytes, and {both} with its gear down too");
    assert!(clean < 60_000 && both < 2 * clean);
}
