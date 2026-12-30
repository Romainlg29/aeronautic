use aeronautic_collision_capture::{Addition, Settings, capture, fit};
use aeronautic_collision_shape::{CollisionShape, Wheel};
use aeronautic_flight_capture::{Piece, Triangle};
use glam::DVec3;

/// A box from one corner to the other, or a wing with its corners moved aft.
fn block(low: [f64; 3], high: [f64; 3], sweep: f64) -> Vec<Triangle> {
    let corner = |at: usize| {
        let pick = |axis: usize| if at >> axis & 1 == 0 { low[axis] } else { high[axis] };
        let x = pick(0);

        DVec3::new(x, pick(1), pick(2) + x.abs() * sweep)
    };

    [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]
        .into_iter()
        .flat_map(|[a, b, c, d]| [[a, b, c], [a, c, d]])
        .map(|corners| corners.map(corner))
        .collect()
}

fn piece(name: &str, triangles: Vec<Triangle>) -> Piece {
    Piece { name: name.into(), triangles }
}

/// A body 2 m square and 20 long, a swept wing 14 m across, and a fin.
fn aircraft() -> Vec<Piece> {
    vec![
        piece("Body", block([-1.0, -1.0, -10.0], [1.0, 1.0, 10.0], 0.0)),
        piece("Wing_R", block([1.0, -0.1, -2.0], [7.0, 0.1, 2.0], 0.5)),
        piece("Wing_L", block([-7.0, -0.1, -2.0], [-1.0, 0.1, 2.0], 0.5)),
        piece("Fin", block([-0.1, 1.0, 7.0], [0.1, 4.0, 10.0], 0.0)),
    ]
}

const VOLUME: f64 = 80.0 + 2.0 * 4.8 + 1.8;

fn wheel(x: f32, z: f32) -> Wheel {
    Wheel { at_meters: [x, -2.0, z], radius_meters: 0.5, width_meters: 0.3, tires: 1 }
}

fn captured(additions: &[Addition]) -> CollisionShape {
    let wheels = vec![wheel(0.0, -7.0), wheel(-2.0, 1.0), wheel(2.0, 1.0)];

    capture(&aircraft(), additions, wheels, "gear", Settings::default()).unwrap()
}

fn volume(shape: &CollisionShape) -> f64 {
    let hulls = &shape.clean().hulls;
    let six = |[a, b, c]: [DVec3; 3]| a.dot(b.cross(c));

    hulls
        .iter()
        .flat_map(|hull| {
            hull.triangles.iter().map(|triangle| {
                six(triangle.map(|corner| DVec3::from(hull.vertices[usize::from(corner)].map(f64::from))))
            })
        })
        .sum::<f64>()
        / 6.0
}

#[test]
fn cuts_an_aircraft_where_its_parts_meet() {
    let shape = captured(&[]);
    let skin: Vec<Triangle> = aircraft().into_iter().flat_map(|piece| piece.triangles).collect();

    // One hull round it all would be 660 m³
    assert!((volume(&shape) / VOLUME - 1.0).abs() < 0.03, "{} of {VOLUME}", volume(&shape));
    assert!(shape.clean().hulls.len() <= 16);
    assert!(fit(&shape.clean().hulls, &skin).most_meters < 0.05);
}

#[test]
fn has_every_corner_of_the_aircraft_in_a_hull() {
    let shape = captured(&[]);

    for corner in aircraft().iter().flat_map(|piece| &piece.triangles).flatten() {
        let out = shape.clean().hulls.iter().map(|hull| {
            let at = |corner: u8| DVec3::from(hull.vertices[usize::from(corner)].map(f64::from));

            hull.triangles
                .iter()
                .map(|[a, b, c]| {
                    (at(*b) - at(*a)).cross(at(*c) - at(*a)).normalize_or_zero().dot(*corner - at(*a))
                })
                .fold(f64::NEG_INFINITY, f64::max)
        });

        assert!(out.fold(f64::INFINITY, f64::min) < 0.03, "{corner}");
    }
}

#[test]
fn is_as_even_as_the_aircraft() {
    let shape = captured(&[]);
    let mut places: Vec<[f32; 3]> =
        shape.clean().hulls.iter().flat_map(|hull| hull.vertices.clone()).collect();
    let mut mirrored: Vec<[f32; 3]> = places.iter().map(|[x, y, z]| [0.0 - x, *y, *z]).collect();

    for list in [&mut places, &mut mirrored] {
        list.sort_by(|one, two| one.partial_cmp(two).unwrap());
    }
    assert_eq!(places, mirrored);
}

#[test]
fn names_what_the_ground_reaches() {
    let shape = captured(&[]);
    let clean = shape.clean();

    // On its belly, then rolled on to its right wing and tipped on its tail
    assert_eq!(clean.touch(0.9, [0.0, 1.0, 0.0]).unwrap().point.part, "Body");
    assert_eq!(clean.touch(3.0, [-0.8, 0.6, 0.0]).unwrap().point.part, "Wing_R");
    assert_eq!(clean.touch(3.0, [0.8, 0.6, 0.0]).unwrap().point.part, "Wing_L");
    // On its back
    assert_eq!(clean.touch(3.5, [0.0, -1.0, 0.0]).unwrap().point.part, "Fin");
    // The root of the wing is in the body, and no flat ground gets there
    assert!(
        clean.points.iter().all(|point| point.at_meters[0].abs() > 6.9 || !point.part.starts_with("Wing"))
    );
}

#[test]
fn strikes_its_tail_and_its_wing() {
    let shape = captured(&[]);
    let tail = shape.tail_strike_radians.unwrap();
    let wing = shape.wing_strike_radians.unwrap();

    // The body's end is 9 m behind the axle and 1 above it, the wing's tip 5 out and 1.9 up
    assert!((1.0 * tail.cos() - 9.0 * tail.sin() + 0.5).abs() < 0.03, "{tail}");
    assert!((1.9 * wing.cos() - 5.0 * wing.sin() + 0.5).abs() < 0.03, "{wing}");
}

#[test]
fn adds_what_hangs_from_it() {
    let bomb = Addition {
        name: "bomb".into(),
        pieces: vec![piece("Bomb", block([2.8, -2.0, -1.0], [3.2, -1.6, 2.0], 0.0))],
        ..Addition::default()
    };
    let gear = Addition { name: "gear".into(), ..bomb.clone() };
    let shape = captured(&[bomb, gear]);
    let [bomb, gear] = ["bomb", "gear"].map(|name| shape.addition(name).unwrap());

    assert_eq!(bomb.touch(1.9, [0.0, 1.0, 0.0]).unwrap().point.part, "Bomb");
    assert_eq!(bomb.hulls.len(), 1);
    // The gear touches by its wheels
    assert!(gear.points.is_empty() && !gear.hulls.is_empty());
}

#[test]
fn says_what_is_wrong() {
    let nothing = capture(&[], &[], Vec::new(), "gear", Settings::default());
    let flat = capture(&aircraft(), &[], Vec::new(), "gear", Settings { vertices: 3, ..Settings::default() });

    assert!(nothing.unwrap_err().contains("nothing of the aircraft"));
    assert!(flat.unwrap_err().contains("4 to 255 corners"));
}
