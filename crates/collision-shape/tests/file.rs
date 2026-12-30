use aeronautic_collision_shape::{CollisionShape, Hull, Point, ReadError, State, Wheel};

fn shape() -> CollisionShape {
    let wedge = Hull {
        vertices: vec![[-1.0, 0.0, 0.0], [1.0, 0.0, 0.0], [0.0, 2.0, 0.0], [0.0, 0.0, 4.0]],
        triangles: vec![[0, 2, 1], [0, 1, 3], [1, 2, 3], [2, 0, 3]],
    };
    let point = |at_meters, part: &str| Point { at_meters, part: part.into() };
    let clean = State {
        points: vec![
            point([0.0, -1.0, 5.0], "Tail"),
            point([4.0, 0.0, 1.0], "Wing"),
            point([0.0; 3], "Tail"),
        ],
        hulls: vec![wedge.clone()],
        ..State::default()
    };
    let bomb =
        State { name: "bomb".into(), points: vec![point([0.0, -2.0, 0.0], "Bomb")], hulls: vec![wedge] };
    let wheels = vec![Wheel { at_meters: [1.0, -2.0, 1.0], radius_meters: 0.4, width_meters: 0.2, tires: 2 }];
    let mut shape = CollisionShape::new(clean, vec![bomb], wheels);

    shape.tail_strike_radians = Some(0.25);

    shape
}

#[test]
fn reads_back_what_it_wrote() {
    let file = shape().to_bytes();
    let read = CollisionShape::from_bytes(&file).unwrap();
    let (written, clean) = (shape(), read.clean());

    assert_eq!((&read.wheels, read.tail_strike_radians), (&written.wheels, Some(0.25)));
    assert_eq!((&clean.points, read.wing_strike_radians), (&written.clean().points, None));
    assert_eq!(read.addition("bomb").unwrap().points[0].part, "Bomb");
    assert_eq!(clean.hulls[0].triangles, written.clean().hulls[0].triangles);

    // To half a step of 4 m in 65535
    for (one, two) in clean.hulls[0].vertices.iter().zip(&written.clean().hulls[0].vertices) {
        assert!(one.iter().zip(two).all(|(one, two)| (one - two).abs() < 3.2e-5), "{one:?} {two:?}");
    }
    assert_eq!(read.to_bytes(), file);
}

/// The page's reader has the same number in `scrape.test.ts`: every corner is the same bits.
#[test]
fn reads_the_fighter_as_the_page_does() {
    let file = include_bytes!("../../../packages/flight-model/test/fixtures/fighter.collision");
    let jet = CollisionShape::from_bytes(file).unwrap();
    let corners = jet.clean().hulls.iter().flat_map(|hull| &hull.vertices).flatten();
    let hash = corners.fold(0x811c_9dc5_u32, |hash, at| (hash ^ at.to_bits()).wrapping_mul(0x0100_0193));

    assert_eq!(hash, 594_442_318);
}

#[test]
fn refuses_what_is_not_whole() {
    let file = shape().to_bytes();
    let mut other = file.clone();

    other[4] = 9;
    assert_eq!(CollisionShape::from_bytes(b"glTF"), Err(ReadError::NotCollisionShape));
    assert_eq!(CollisionShape::from_bytes(&other), Err(ReadError::OtherVersion(9)));
    for length in 4..file.len() {
        assert_eq!(CollisionShape::from_bytes(&file[..length]), Err(ReadError::Damaged), "{length} bytes");
    }
    assert_eq!(CollisionShape::from_bytes(&[file, vec![0]].concat()), Err(ReadError::Damaged));
}

#[test]
fn finds_the_deepest_in_the_ground() {
    let shape = shape();
    let level = shape.clean().touch(0.75, [0.0, 1.0, 0.0]).unwrap();

    assert_eq!((level.point.part.as_str(), level.depth_meters), ("Tail", 0.25));
    assert_eq!(shape.clean().touch(1.5, [0.0, 1.0, 0.0]), None);
    // On its right side
    assert_eq!(shape.clean().touch(1.0, [-1.0, 0.0, 0.0]).unwrap().point.part, "Wing");
}
