use aeronautic_hit_map::{Brick, Burst, Contents, Hit, HitMap, ParseError, encode};

const PARTS: [&str; 3] = ["left wing", "right wing", "engine"];

/// Three by two by two bricks, a third of their cells full. The page's reader has the same
/// file and numbers in its tests: packages/damage/test/hitMap.test.ts
fn file() -> Vec<u8> {
    let mut seed = 7u32;
    let mut next = move || {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        seed >> 16
    };
    let bricks: Vec<Brick> = (0..5)
        .map(|_| {
            let mut brick = Brick { bits: 0, parts: vec![] };

            for bit in 0..64 {
                if next() % 12 == 0 {
                    brick.bits |= 1 << bit;
                    brick.parts.push((next() % 3) as u8);
                }
            }
            brick
        })
        .collect();
    let grids: Vec<u16> = (0..24).map(|_| (next() % 6) as u16).collect();

    encode(&Contents {
        cell: 0.1,
        least: [-0.6, -0.4, -0.3],
        size: [3, 2, 2],
        parts: &PARTS,
        states: &["clean", "gear down"],
        bricks: &bricks,
        grids: &grids,
    })
}

#[test]
fn reads_the_names() {
    let bytes = file();
    let map = HitMap::parse(&bytes).unwrap();

    assert!(map.parts().eq(PARTS));
    assert_eq!((map.part("engine"), map.part("tail")), (Some(2), None));
    assert_eq!((map.state("gear down"), map.state("bay open")), (Some(1), None));
    assert!((map.cell_meters() - 0.1).abs() < 1e-7);
}

#[test]
fn gives_the_bits_the_page_does() {
    let bytes = file();
    let map = HitMap::parse(&bytes).unwrap();
    let hit = |part, fraction, position| Some(Hit { part, fraction, position });
    let ways = [
        (
            map.trace(0, [-3.0, 0.1, 0.05], [3.0, -0.1, 0.12], None),
            hit(1, 0.43333332985639567, [-0.4000000208616261, 0.013333334028720861, 0.0803333330899477]),
        ),
        (
            map.trace(0, [0.2, 2.0, 0.1], [0.2, -2.0, 0.1], Some(1)),
            hit(2, 0.5750000011175871, [0.2, -0.30000000447034836, 0.1]),
        ),
        (
            map.trace(1, [1.0, 0.9, -1.1], [-0.7, -0.6, 0.8], None),
            hit(2, 0.8000000029802322, [-0.36000000506639473, -0.30000000447034825, 0.42000000566244133]),
        ),
        (map.trace(1, [-0.3, -0.2, 0.0], [0.7, 0.4, 0.9], Some(0)), None),
    ];

    for (found, truth) in ways {
        assert_eq!(found, truth);
    }
    let mut hits = [0.0; 3];
    let mut areas = [0.0; 3];

    map.burst(
        1,
        [0.4, 0.9, -0.2],
        &Burst { fragments: 500.0, rays: 64, seed: 0.25, depth_meters: 0.0 },
        &mut hits,
    );
    assert_eq!(hits, [0.39691251485102447, 11.965553351555617, 7.532217895357986]);
    let deep = Burst { fragments: 500.0, rays: 64, seed: 0.25, depth_meters: 0.5 };
    let mut reached = [0.0; 3];

    map.burst(1, [0.4, 0.9, -0.2], &deep, &mut reached);
    assert_eq!(reached, [1.0735674014977261, 13.062472736130431, 9.589127637966923]);
    map.exposed_square_meters(0, [1.0, -2.0, 0.5], 100, &mut areas);
    assert_eq!(areas, [0.0671430643849522, 0.26857616409709534, 0.2282888281464283]);
}

#[test]
fn takes_any_way_at_all() {
    let bytes = file();
    let map = HitMap::parse(&bytes).unwrap();
    let odd = [0.0, -0.0, 1e300, -1e300, f64::INFINITY, f64::NAN, 1e-300, 0.1, -0.6, 0.5];

    for at in 0..10_000 {
        let pick = |by: usize| odd[at / by % odd.len()];

        map.trace(0, [pick(1), 0.0, pick(10)], [pick(100), pick(1_000), 0.05], None);
    }
}

#[test]
fn refuses_what_it_cannot_read() {
    let bytes = file();
    let with = |at: usize, value: u8| {
        let mut changed = bytes.clone();

        changed[at] = value;
        HitMap::parse(&changed).err()
    };

    assert_eq!(HitMap::parse(b"glTF").err(), Some(ParseError::NotHitMap));
    assert_eq!(with(4, 9), Some(ParseError::Version(9)));
    // A longer grid, a part and a state fewer, and a cell's part that there is not
    for (at, value) in [(28, 9), (34, 2), (35, 1), (37, 1), (bytes.len() - 1, 3)] {
        assert_eq!(with(at, value), Some(ParseError::Damaged), "byte {at}");
    }
    for length in HEADER..bytes.len() {
        assert_eq!(HitMap::parse(&bytes[..length]).err(), Some(ParseError::Damaged), "{length} bytes");
    }
}

const HEADER: usize = 44;
