use aeronautic_shape::{
    BODY_STATIONS, Body, Dials, Frame, ReadError, Secondary, SecondaryKind, Shape, WING_STATIONS, Wing,
};

fn table<const COUNT: usize>(first: f32) -> [f32; COUNT] {
    std::array::from_fn(|station| first + station as f32 / 8.0)
}

fn shape(secondary: Option<Secondary>, engines: Vec<[f32; 3]>) -> Shape {
    Shape {
        frame: Frame { position: [0.0, 1.0, 2.0], ..Frame::default() },
        min: [-9.0, -1.0, -7.0],
        max: [8.0, 2.0, 7.0],
        cell_meters: 0.008,
        source: 0xdead_beef,
        dials: Dials { span_meters: 14.0, fuselage_height_meters: -0.5, ..Dials::default() },
        wing: Wing {
            semispan_meters: 7.0,
            leading_meters: table::<WING_STATIONS>(1.0),
            chord_meters: table::<WING_STATIONS>(2.0),
            mid_meters: table::<WING_STATIONS>(3.0),
            thickness: table::<WING_STATIONS>(4.0),
            loading: table::<WING_STATIONS>(5.0),
        },
        secondary,
        body: Body {
            area_square_meters: table::<BODY_STATIONS>(6.0),
            half_width_meters: table::<BODY_STATIONS>(7.0),
            bottom_meters: table::<BODY_STATIONS>(8.0),
            top_meters: table::<BODY_STATIONS>(9.0),
        },
        engines,
    }
}

const CANARD: Secondary = Secondary {
    kind: SecondaryKind::Canard,
    semispan_meters: 2.5,
    tip_leading_meters: -4.0,
    tip_chord_meters: 0.6,
    tip_height_meters: 0.3,
    area_square_meters: 5.0,
};

#[test]
fn reads_back_what_it_wrote() {
    for shape in [
        shape(None, vec![]),
        shape(Some(CANARD), vec![[7.0, 0.1, 0.7], [7.0, 0.1, -0.7]]),
        shape(Some(Secondary { kind: SecondaryKind::Tail, ..CANARD }), vec![[7.0, 0.1, 0.0]]),
    ] {
        assert_eq!(Shape::from_bytes(&shape.to_bytes()), Ok(shape));
    }
}

#[test]
fn stays_small() {
    assert_eq!(shape(None, vec![[0.0; 3]; 2]).to_bytes().len(), 2504);
}

#[test]
fn refuses_what_it_cannot_read() {
    let file = shape(Some(CANARD), vec![[0.0; 3]]).to_bytes();
    let with = |at: usize, value: u32| {
        let mut changed = file.clone();

        changed[at..at + 4].copy_from_slice(&value.to_le_bytes());
        Shape::from_bytes(&changed)
    };

    assert_eq!(Shape::from_bytes(b"glTF"), Err(ReadError::NotAShape));
    assert_eq!(Shape::from_bytes(b"ASHP"), Err(ReadError::OtherVersion(0)));
    assert_eq!(with(4, 9), Err(ReadError::OtherVersion(9)));
    assert_eq!(with(24, u32::MAX), Err(ReadError::Damaged));
    assert_eq!(with(28, 7), Err(ReadError::Damaged));

    for length in 8..file.len() {
        assert_eq!(Shape::from_bytes(&file[..length]), Err(ReadError::Damaged), "{length} bytes");
    }
}
