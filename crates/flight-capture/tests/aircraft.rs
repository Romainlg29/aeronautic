//! Whole aircraft, as plain as they can be, all the way to what a flight model reads.
use aeronautic_flight_capture::{
    Captured, Change, Hand, Kind, MovingPart, Piece, Settings, Triangle, capture,
};
use aeronautic_flight_data::{Air, Channel, Controls, Lifting, Push};
use glam::DVec3;

/// Flat between four corners, two centimetres thick across `thick`.
fn slab(corners: [DVec3; 4], thick: DVec3) -> Vec<Triangle> {
    let [one, two, three, four] = corners;

    [-0.01, 0.01]
        .into_iter()
        .flat_map(|side| {
            let moved = |corner: DVec3| corner + thick * side;

            [[one, two, three].map(moved), [one, three, four].map(moved)]
        })
        .collect()
}

/// A delta of 12 m span and 10 m chord about its middle, on a body, with a fin.
fn aircraft() -> Vec<Triangle> {
    let at = DVec3::new;
    let mut triangles = Vec::new();

    for side in [1.0, -1.0] {
        triangles.extend(slab(
            [at(0.0, 0.0, -5.0), at(6.0 * side, 0.0, 4.0), at(6.0 * side, 0.0, 5.0), at(0.0, 0.0, 5.0)],
            DVec3::Y,
        ));
    }
    for height in [-0.6, 0.6] {
        triangles.extend(slab(
            [at(-0.6, height, -9.0), at(0.6, height, -9.0), at(0.6, height, 5.0), at(-0.6, height, 5.0)],
            DVec3::Y,
        ));
    }
    for out in [-0.6, 0.6] {
        triangles.extend(slab(
            [at(out, -0.6, -9.0), at(out, 0.6, -9.0), at(out, 0.6, 5.0), at(out, -0.6, 5.0)],
            DVec3::X,
        ));
    }
    triangles
        .extend(slab([at(0.0, 0.6, 1.0), at(0.0, 3.6, 4.0), at(0.0, 3.6, 5.5), at(0.0, 0.6, 5.0)], DVec3::X));

    triangles
}

#[test]
fn is_cut_for_its_boom_as_it_is_heard() {
    let captured = captured();
    let boom = captured.data.boom().expect("a boom");
    // The body is 1.2 m square to its blunt end, and the wings end 2 cm thick
    let wake = 1.2 * 1.2 + 12.0 * 0.02;

    for cut in &boom.cuts {
        // However it is cut, the air behind what is blunt does not turn in, and there is
        // all of its lift
        let last = *cut.areas_square_meters.last().unwrap();

        assert!((last / wake - 1.0).abs() < 0.02, "{last} m², not {wake}");
        assert!((cut.lift_shares.last().unwrap() - 1.0).abs() < 1e-3);
    }

    // From below, the fin over it is heard last, and from above first
    let [below, above] = [&boom.cuts[0], &boom.cuts[4]];

    assert!(below.length_meters > above.length_meters);
}

fn captured() -> Captured {
    capture(&aircraft(), &[], &[], Settings::default()).expect("an aircraft")
}

fn push(captured: &Captured, mach: f32, change: impl Fn(&mut Air, &mut Controls)) -> Push {
    let mut controls = Controls::default();
    let mut air = Air {
        density_kilograms_per_cubic_meter: 1.0,
        speed_meters_per_second: 100.0,
        mach,
        ..Air::default()
    };

    change(&mut air, &mut controls);

    captured.data.push(&air, &controls)
}

#[test]
fn measures_what_is_there() {
    let captured = captured();
    let fins = captured.fins.expect("a fin");

    assert!((captured.wing.span_meters - 12.0).abs() < 0.05, "{:?}", captured.wing);
    assert!((captured.wing.sweep_radians.to_degrees() - 56.3).abs() < 1.0, "{:?}", captured.wing);
    assert_eq!(fins.count, 1);
    assert!((fins.height_meters - 3.0).abs() < 0.25, "{fins:?}");
    assert!((fins.root_chord_meters - 4.0).abs() < 0.25, "{fins:?}");
    assert!((captured.body.length_meters - 14.5).abs() < 0.2, "{:?}", captured.body);
}

#[test]
fn answers_the_air_and_the_stick_the_right_way() {
    let captured = captured();

    for mach in [0.3, 0.95, 1.6] {
        let of = |change: fn(&mut Air, &mut Controls)| push(&captured, mach, change);
        let climbing = of(|air, _| air.angle_of_attack_radians = 0.1);
        assert!(climbing.force[1] > 0.0 && climbing.force[2] > 0.0, "it lifts and drags: {climbing:?}");

        let from_right = of(|air, _| air.sideslip_sine = 0.1);
        assert!(from_right.force[0] < 0.0, "air from the right pushes it left: {from_right:?}");
        assert!(from_right.moment[1] < 0.0, "its fin turns the nose into the wind: {from_right:?}");
        let climbing_in_it = of(|air, _| (air.sideslip_sine, air.angle_of_attack_radians) = (0.1, 0.15));
        assert!(climbing_in_it.moment[2] > 0.0, "its sweep lifts the right wing: {climbing_in_it:?}");

        assert!(of(|air, _| air.turn = [0.2, 0.0, 0.0]).moment[0] < 0.0, "pitching is damped");
        assert!(of(|air, _| air.turn = [0.0, 0.2, 0.0]).moment[1] < 0.0, "yawing is damped");
        assert!(of(|air, _| air.turn = [0.0, 0.0, 0.2]).moment[2] < 0.0, "rolling is damped");

        assert!(of(|_, stick| stick.pitch = 1.0).moment[0] > 0.0, "stick aft, nose up");
        assert!(of(|_, stick| stick.roll = 1.0).moment[2] < 0.0, "stick right, right wing down");
        assert!(of(|_, stick| stick.yaw = 1.0).moment[1] < 0.0, "right pedal, nose right");
    }
}

#[test]
fn feels_the_same_on_either_side() {
    let captured = captured();
    let right = push(&captured, 0.6, |air, stick| (air.sideslip_sine, stick.roll) = (0.2, 0.5));
    let left = push(&captured, 0.6, |air, stick| (air.sideslip_sine, stick.roll) = (-0.2, -0.5));

    assert_eq!(right.force[0], -left.force[0]);
    assert_eq!(right.moment[1..], left.moment[1..].iter().map(|turn| -turn).collect::<Vec<_>>());
}

#[test]
fn says_where_along_the_span_it_lifts() {
    let captured = captured();
    let data = &captured.data;
    let spread = data.lift_spread().expect("a capture has one");
    let sum = |lifting, mach| 2.0 * spread.strips(lifting, mach).iter().sum::<f32>();

    for (mach, number) in data.machs().iter().enumerate() {
        let row = data.row(*number, 0.0);
        let close = |got: f32, wanted: f32| (got - wanted).abs() < 0.01 * wanted.abs().max(0.1);

        // The strips add up to what the whole aircraft is pushed with
        assert!(close(sum(Lifting::Pull, mach), row[Channel::PullUp as usize]), "at Mach {number}");
        assert!((sum(Lifting::Vortex, mach) - 1.0).abs() < 1e-3, "at Mach {number}");

        // And no vortex starts on the body
        assert_eq!(spread.strips(Lifting::Vortex, mach)[0], 0.0);

        // Turned about its middle, the wing lifts more the further out
        let rolling = spread.strips(Lifting::RollRate, mach);

        assert!(rolling[0] > rolling[10], "the right wing goes up at Mach {number}: {rolling:?}");
    }

    let alpha = data.alphas().iter().position(|alpha| (*alpha - 0.2618).abs() < 0.01).expect("15°");
    let vortex = spread.vortex_square_meters[data.alphas().len() + alpha];
    let up = data.row(data.machs()[1], data.alphas()[alpha])[Channel::Up as usize];

    assert!((0.1..0.5).contains(&(vortex / up)), "the vortices lift {vortex} of {up}");
}

#[test]
fn stalls_and_then_is_a_plate() {
    let captured = captured();
    let lift = |alpha: f32| push(&captured, 0.3, |air, _| air.angle_of_attack_radians = alpha).force;
    let across = lift(std::f32::consts::FRAC_PI_2);
    let plate = 5000.0 * 1.17 * 71.0;

    assert!(lift(0.4)[1] > lift(0.2)[1] && lift(0.2)[1] > lift(0.1)[1]);
    assert!((across[1] / plate - 1.0).abs() < 0.1, "{across:?}, not {plate}");
    assert!((lift(-0.2)[1] + lift(0.2)[1]).abs() < 1.0, "the same upside down");
}

#[test]
fn turns_by_the_parts_that_the_model_has() {
    let at = DVec3::new;
    let brake = |hand, out: f64| MovingPart {
        kind: Kind::DragRudder,
        hand,
        throw_radians: 0.9,
        triangles: slab(
            [
                at(out - 0.5, 0.0, 4.0),
                at(out + 0.5, 0.0, 4.0),
                at(out + 0.5, 0.0, 5.0),
                at(out - 0.5, 0.0, 5.0),
            ],
            DVec3::Y,
        ),
    };
    let parts = [brake(Hand::Right, 5.0), brake(Hand::Left, -5.0)];
    let captured = capture(&aircraft(), &parts, &[], Settings::default()).expect("an aircraft");
    let still = push(&captured, 0.5, |_, _| ());
    let right_pedal = push(&captured, 0.5, |_, stick| stick.yaw = 1.0);
    let left_pedal = push(&captured, 0.5, |_, stick| stick.yaw = -1.0);
    // Half of its two skins, which is one square metre, at sin 0.9 of a plate's drag
    let drag = 5000.0 * 1.17 * 0.9_f32.sin();

    assert!((right_pedal.force[2] - still.force[2] - drag).abs() < drag * 0.02, "{right_pedal:?}");
    assert_eq!(right_pedal.force[2], left_pedal.force[2], "either way it brakes");
    assert!(right_pedal.moment[1] < 0.0 && left_pedal.moment[1] > 0.0);
}

/// A closed box between two corners, in triangles.
fn cuboid(least: DVec3, most: DVec3) -> Vec<Triangle> {
    let corner = |bits: usize| {
        let pick = |axis: usize| if bits >> axis & 1 == 1 { most[axis] } else { least[axis] };

        DVec3::new(pick(0), pick(1), pick(2))
    };

    [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]
        .into_iter()
        .flat_map(|face| {
            let [one, two, three, four] = face.map(corner);

            [[one, two, three], [one, three, four]]
        })
        .collect()
}

fn captured_with(name: &str, least: DVec3, most: DVec3) -> Captured {
    let pieces = vec![Piece { name: name.into(), triangles: cuboid(least, most) }];
    let change = Change { name: "added".into(), pieces, left: None };

    capture(&aircraft(), &[], &[change], Settings::default()).expect("an aircraft")
}

#[test]
fn drags_by_what_sticks_out() {
    let at = DVec3::new;
    // Half a metre square, under the wing on the right
    let wheel = captured_with("WHEEL_R", at(2.0, -1.5, 2.0), at(2.5, -1.0, 2.5));
    let brick = captured_with("BRICK", at(2.0, -1.5, 2.0), at(2.5, -1.0, 2.5));
    let [wheel, brick] = [&wheel, &brick].map(|captured| &captured.data.additions()[0]);

    assert!((wheel.drag_square_meters[0] - 0.25 * 0.25 * 1.2).abs() < 0.004, "{wheel:?}");
    assert!((brick.drag_square_meters[0] / wheel.drag_square_meters[0] - 4.8).abs() < 0.01);
    assert!((brick.drag_at_meters[0] - 2.25).abs() < 0.01, "{brick:?}");
    assert!((brick.drag_at_meters[1] + 1.25).abs() < 0.01, "{brick:?}");

    // All of it in the body
    let inside = captured_with("WHEEL_R", at(-0.2, -0.2, 0.0), at(0.2, 0.2, 0.4));

    assert_eq!(inside.data.additions()[0].drag_square_meters[0], 0.0);
}

#[test]
fn drags_less_when_it_is_long_until_it_makes_waves() {
    let at = DVec3::new;
    let store = captured_with("STORE", at(2.0, -1.2, 0.0), at(2.2, -1.0, 4.0));
    let drag = &store.data.additions()[0].drag_square_meters;
    let past = store.data.machs().iter().position(|mach| *mach > 1.1).unwrap();
    // A brick of the same section
    let blunt = 0.04 * 1.2 * 1.2;

    assert!(drag[0] < blunt / 2.0 && drag[0] > 0.005, "{drag:?}");
    assert!(drag[past] > 1.1 * drag[0], "{drag:?}");
}

#[test]
fn drags_by_the_hole_it_leaves() {
    // The belly gone from under the body, with what is above it still there
    let left = aircraft()
        .into_iter()
        .filter(|triangle| !triangle.iter().all(|corner| (corner.y + 0.6).abs() < 0.02))
        .collect();
    let change = Change { name: "added".into(), pieces: Vec::new(), left: Some(left) };
    let captured = capture(&aircraft(), &[], &[change], Settings::default()).expect("an aircraft");
    let drag = captured.data.additions()[0].drag_square_meters[0];

    // Fourteen metres by 1.2, less what the wing's roots are above
    assert!((0.02 * 16.8 * 0.7..0.05 * 16.8 * 1.05).contains(&drag), "{drag}");
}
