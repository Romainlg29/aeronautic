//! Wings and bodies whose measures are known, captured and measured again.
use aeronautic_airframe::Gpu;
use aeronautic_shape::SecondaryKind;
use aeronautic_shape_capture::Error;
use aeronautic_shape_capture::measure::{Measured, measure_airframe};
use aeronautic_shape_capture::views::{AirframeViews, Triangle, depth_views};
use std::f32::consts::TAU;

type Point = [f32; 3];

/// A closed surface over a grid of points, `place` taking both of its shares.
fn surface(columns: usize, rows: usize, place: impl Fn(f32, f32) -> Point) -> Vec<Triangle> {
    let at = |column: usize, row: usize| place(column as f32 / columns as f32, row as f32 / rows as f32);

    (0..columns)
        .flat_map(|column| (0..rows).map(move |row| (column, row)))
        .flat_map(|(column, row)| {
            let corners =
                [at(column, row), at(column + 1, row), at(column + 1, row + 1), at(column, row + 1)];

            [[corners[0], corners[1], corners[2]], [corners[0], corners[2], corners[3]]]
        })
        .collect()
}

/// A biconvex wing. `edges` takes how far out it is and gives the leading and trailing edge.
fn wing(semispan: f32, thickness: f32, height: f32, edges: impl Fn(f32) -> [f32; 2] + Copy) -> Vec<Triangle> {
    [1.0, -1.0]
        .into_iter()
        .flat_map(|side| {
            surface(96, 32, move |across, along| {
                let span = (across * 2.0 - 1.0) * semispan;
                let [leading, trailing] = edges(span.abs());
                let chord = trailing - leading;
                let section = 2.0 * thickness * chord * along * (1.0 - along);

                [leading + along * chord, height + side * section, span]
            })
        })
        .collect()
}

/// A round body along x, at some place along the span.
fn round_body(nose: f32, length: f32, radius: f32, span: f32) -> Vec<Triangle> {
    surface(1, 64, |along, around| {
        let (sine, cosine) = (around * TAU).sin_cos();

        [nose + along * length, radius * cosine, span + radius * sine]
    })
}

fn views(triangles: &[Triangle], resolution: u32) -> Result<AirframeViews, Error> {
    let gpu = Gpu::open().expect("a GPU, or a software one");

    depth_views(&gpu.device, &gpu.queue, triangles, resolution)
}

fn measure(triangles: &[Triangle]) -> Measured {
    measure_airframe(&views(triangles, 1024).unwrap()).unwrap()
}

#[track_caller]
fn assert_near(value: f32, expected: f32, tolerance: f32) {
    assert!((value - expected).abs() <= tolerance, "{value} is not {expected} to {tolerance}");
}

const TAPERED: fn(f32) -> [f32; 2] = |span| [-3.0 + span, 3.0 + span * 0.4];

#[test]
fn sees_both_sides_of_a_wing() {
    let views = views(&wing(6.0, 0.06, 0.5, TAPERED), 512).unwrap();
    let top = &views.top;
    let pixel = |x: f64, span: f64| {
        let column = ((x - top.origin[0]) / top.cell_meters) as usize;
        let row = ((span - top.origin[1]) / top.cell_meters) as usize;

        row * top.width + column
    };

    // Two metres out, at the middle of a chord that is 4.8 m long there
    assert_near(top.far[pixel(1.4, 2.0)], 0.5 + 0.03 * 4.8, 2e-3);
    assert_near(top.near[pixel(1.4, 2.0)], 0.5 - 0.03 * 4.8, 2e-3);
    assert!(top.near[pixel(-2.0, 5.0)].is_nan());
    // Which end of the span is which
    assert_near(top.origin[1] as f32, -6.0, 0.1);
}

#[test]
fn measures_a_tapered_wing() {
    let measured = measure(&wing(6.0, 0.06, 0.5, TAPERED));
    let dials = measured.dials;

    assert_near(dials.span_meters, 12.0, 1e-3);
    assert_near(dials.apex_meters, -3.0, 0.03);
    assert_near(dials.root_chord_meters, 6.0, 0.05);
    assert_near(dials.leading_edge_sweep_radians.to_degrees(), 45.0, 0.3);
    assert_near(dials.thickness, 0.06, 2e-3);
    assert_near(dials.wing_height_meters, 0.5, 5e-3);
    assert_near(dials.root_span_meters, 0.0, 0.0);
    assert_eq!(measured.secondary, None);

    let half = measured.wing.leading_meters.len() / 2;
    let out = 6.0 * half as f32 / 63.0;

    assert_near(measured.wing.leading_meters[half], -3.0 + out, 0.03);
    assert_near(measured.wing.chord_meters[half], 6.0 - 0.6 * out, 0.04);
}

#[test]
fn tells_the_body_from_the_wing() {
    let mut triangles = wing(6.0, 0.05, 0.0, TAPERED);

    triangles.extend(round_body(-8.0, 14.0, 0.8, 0.0));

    let measured = measure(&triangles);
    let body = measured.body;

    assert_near(measured.dials.root_span_meters, 0.8, 0.15);
    assert_near(measured.dials.nose_meters, 8.0, 0.02);
    assert_near(measured.dials.fuselage_length_meters, 14.0, 0.04);
    assert_near(body.area_square_meters[8], 0.64 * std::f32::consts::PI, 0.05);
    assert_near(body.half_width_meters[8], 0.8, 0.02);
    assert_near(body.top_meters[8], 0.8, 0.02);
    assert_near(body.bottom_meters[8], -0.8, 0.02);
}

#[test]
fn takes_the_canard_of_an_aircraft_with_a_longer_tail_too() {
    let mut triangles = wing(6.0, 0.05, 0.0, TAPERED);

    triangles.extend(wing(2.0, 0.05, 0.3, |span| [-6.0 + span * 0.5, -4.8 + span * 0.3]));
    triangles.extend(wing(3.0, 0.05, 0.0, |span| [6.0 + span * 0.5, 8.5 + span * 0.2]));
    triangles.extend(round_body(-9.0, 18.0, 0.6, 0.0));

    let secondary = measure(&triangles).secondary.expect("a second surface");

    assert_eq!(secondary.kind, SecondaryKind::Canard);
    assert_near(secondary.semispan_meters, 2.0, 0.12);
    assert_near(secondary.tip_leading_meters, -5.0, 0.12);
}

#[test]
fn finds_a_tailplane_and_a_canard() {
    let tail = |span: f32| [6.0 + span * 0.5, 7.5 + span * 0.2];
    let canard = |span: f32| [-7.0 + span * 0.5, -5.5 + span * 0.2];

    for (second, kind) in
        [(tail as fn(f32) -> [f32; 2], SecondaryKind::Tail), (canard, SecondaryKind::Canard)]
    {
        let mut triangles = wing(6.0, 0.05, 0.0, TAPERED);

        triangles.extend(wing(2.0, 0.05, 0.3, second));
        triangles.extend(round_body(-9.0, 18.0, 0.6, 0.0));

        let secondary = measure(&triangles).secondary.expect("a second surface");

        assert_eq!(secondary.kind, kind);
        assert_near(secondary.semispan_meters, 2.0, 0.12);
        assert_near(secondary.tip_leading_meters, second(2.0)[0], 0.12);
        assert_near(secondary.tip_height_meters, 0.3, 0.02);
        assert_near(secondary.area_square_meters, 4.0 * 1.2, 0.3);
    }
}

#[test]
fn tells_what_overlaps_the_wing_from_it() {
    let straight = |span: f32| [-1.0 + span * 0.1, 2.0 - span * 0.15];
    let canard = |span: f32| [-2.5 + span * 0.1, -0.4];
    let tail = |span: f32| [1.0 + span * 0.1, 2.8];
    let bare = [wing(6.0, 0.05, 0.0, straight), round_body(-6.0, 13.0, 0.7, 0.0)].concat();
    let plain = measure(&bare);

    for (second, height, kind) in
        [(canard as fn(f32) -> [f32; 2], 1.1, SecondaryKind::Canard), (tail, -1.1, SecondaryKind::Tail)]
    {
        let measured = measure(&[bare.clone(), wing(2.5, 0.05, height, second)].concat());
        let secondary = measured.secondary.expect("a second surface");
        let station = 17;
        let out = 6.0 * station as f32 / 63.0;

        assert_eq!(secondary.kind, kind);
        assert_near(secondary.semispan_meters, 2.5, 0.12);
        assert_near(secondary.tip_leading_meters, second(2.5)[0], 0.05);
        assert_near(secondary.tip_height_meters, height, 0.02);
        // And the wing and the body are as they are without it
        assert_near(measured.wing.leading_meters[station], straight(out)[0], 0.03);
        assert_near(measured.wing.chord_meters[station], straight(out)[1] - straight(out)[0], 0.05);
        assert_near(measured.wing.mid_meters[station], 0.0, 0.01);
        assert_near(measured.wing.thickness[station], 0.05, 4e-3);
        assert_near(measured.dials.fuselage_radius_meters, plain.dials.fuselage_radius_meters, 0.02);
    }
}

#[test]
fn reads_a_biplane_as_two_wings() {
    let mut triangles = wing(6.0, 0.05, 0.0, TAPERED);

    triangles.extend(wing(6.0, 0.05, 1.8, TAPERED));

    let measured = measure(&triangles);
    let secondary = measured.secondary.expect("a second wing");

    // The higher is the wing, and the other lifts as hard as a canard
    assert_near(measured.dials.wing_height_meters, 1.8, 0.02);
    assert_near(measured.dials.root_chord_meters, 6.0, 0.06);
    assert_eq!(secondary.kind, SecondaryKind::Canard);
    assert_near(secondary.semispan_meters, 6.0, 0.12);
    assert_near(secondary.tip_height_meters, 0.0, 0.02);
}

#[test]
fn takes_an_engine_under_the_wing_for_no_body() {
    let plain = wing(6.0, 0.05, 0.0, TAPERED);
    let mut triangles = plain.clone();

    triangles.extend(round_body(-8.0, 14.0, 0.8, 0.0));
    triangles.extend(round_body(-2.5, 3.0, 0.3, 2.5));
    triangles.extend(round_body(-2.5, 3.0, 0.3, -2.5));

    assert_near(measure(&triangles).dials.root_span_meters, 0.8, 0.15);
}

#[test]
fn does_not_mistake_a_flaps_gap_for_the_end_of_the_wing() {
    // 3 cm of clear air ahead of the flaps: four pixels
    let ahead = |span: f32| [-3.0 + span, 1.5 + span * 0.4];
    let flaps = |span: f32| [1.53 + span * 0.4, 3.0 + span * 0.4];
    let mut triangles = wing(6.0, 0.05, 0.0, ahead);

    triangles.extend(wing(6.0, 0.05, 0.0, flaps));

    let measured = measure(&triangles);

    assert_near(measured.dials.root_chord_meters, 6.0, 0.06);
    assert_eq!(measured.secondary, None);
}

#[test]
fn lifts_an_untapered_unswept_wing_almost_as_an_ellipse() {
    let loading = measure(&wing(10.0, 0.05, 0.0, |_| [0.0, 0.5])).wing.loading;
    let mean = loading.windows(2).map(|pair| f32::midpoint(pair[0], pair[1])).sum::<f32>() / 63.0;

    assert_near(mean, 1.0, 1e-4);
    assert!(loading[0] > 1.0 && loading[0] < 1.27, "{}", loading[0]);
    assert!(loading.windows(2).all(|pair| pair[1] <= pair[0] + 1e-3), "falls towards the tip");
    assert_near(loading[63], 0.0, 0.0);
}

#[test]
fn says_what_is_wrong() {
    let nothing: &[Triangle] = &[];
    let model = wing(6.0, 0.05, 0.0, TAPERED);

    assert_eq!(views(nothing, 256).unwrap_err(), Error::NothingToCapture);
    assert!(matches!(views(&model, 1), Err(Error::Resolution { resolution: 1, .. })));
    assert!(matches!(views(&model, 1 << 20), Err(Error::Resolution { .. })));
}
