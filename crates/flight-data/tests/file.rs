//! What is written is read back, what is no such file is refused, and pushes add up.
use aeronautic_flight_data::{
    Addition, Air, Channel, Controls, FlightData, LiftSpread, Lifting, Push, ReadError, Reference,
};

/// An aircraft whose every number is its channel's place, times one more than the Mach
/// number, but that lifts by its angle of attack.
fn data() -> FlightData {
    let machs = vec![0.0_f32, 1.0, 2.0];
    let alphas = vec![-1.0_f32, 0.0, 1.0];
    let mut rows = Vec::new();

    for mach in &machs {
        for alpha in &alphas {
            let mut row: [f32; Channel::COUNT] = std::array::from_fn(|channel| channel as f32 * (mach + 1.0));

            row[Channel::Up as usize] = 40.0 * alpha;
            rows.push(row);
        }
    }

    let reference = Reference {
        wing_area_square_meters: 40.0,
        span_meters: 10.0,
        crossflow_square_meters: 5.0,
        crossflow_at_meters: 2.0,
        airbrake_drag_square_meters: 3.0,
        centre_of_mass_meters: [0.0, 0.1, 0.2],
        ..Reference::default()
    };

    FlightData::new(reference, machs, alphas, &rows)
}

/// Fifty pascals of air from straight ahead.
fn air() -> Air {
    Air { density_kilograms_per_cubic_meter: 1.0, speed_meters_per_second: 10.0, ..Air::default() }
}

#[test]
fn reads_what_it_wrote() {
    let data = data();
    let read = FlightData::from_bytes(&data.to_bytes()).unwrap();

    assert_eq!(read.reference, data.reference);
    assert_eq!((read.machs(), read.alphas()), (data.machs(), data.alphas()));

    for mach in [0.0, 0.3, 1.7] {
        for (one, two) in data.row(mach, 0.4).iter().zip(read.row(mach, 0.4)) {
            // A step of the file is 1/32767 of the most of its channel
            assert!((one - two).abs() <= 0.003, "{one} {two}");
        }
    }
}

#[test]
fn reads_what_may_be_added_to_it() {
    let bay = Addition {
        mass_kilograms: 85.0,
        mass_at_meters: [1.0, -0.5, 2.0],
        name: "bay open, à moitié".into(),
        drag_square_meters: vec![0.1, 0.2, 0.3],
        drag_at_meters: [1.0, 2.0, 3.0],
        side_square_meters: 4.0,
        side_at_meters: [5.0, 6.0, 7.0],
        up_square_meters: 8.0,
        up_at_meters: [9.0, 10.0, 11.0],
    };
    let gear = Addition { name: "gear".into(), ..bay.clone() };
    let bytes = data().with_additions(vec![gear.clone(), bay.clone()]).to_bytes();
    let read = FlightData::from_bytes(&bytes).unwrap();

    assert_eq!((read.gear(), read.additions()), (Some(&gear), [bay].as_slice()));
    assert_eq!(read.to_bytes(), bytes);
    assert_eq!(FlightData::from_bytes(&bytes[..bytes.len() - 1]).err(), Some(ReadError::Damaged));

    // What weighs nothing takes no room, and is read as such
    let light = Addition { mass_kilograms: 0.0, mass_at_meters: [0.0; 3], ..gear };
    let lighter = data().with_additions(vec![light.clone()]).to_bytes();

    assert!(!lighter.windows(4).any(|tag| tag == b"MASS"));
    assert_eq!(FlightData::from_bytes(&lighter).unwrap().gear(), Some(&light));
}

#[test]
fn reads_where_it_lifts() {
    let spread = LiftSpread {
        edges_meters: vec![0.0, 2.0, 5.0],
        controls: vec![0.25, 1.0, 0.5],
        vortex_square_meters: vec![-32767.0, 0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0],
        // Two strips and the rest, at three Mach numbers
        strips_square_meters: (0..Lifting::COUNT * 9).map(|index| [0.0, 32767.0][index % 2]).collect(),
    };
    let data = data().with_lift_spread(spread.clone());
    let bytes = data.to_bytes();
    let read = FlightData::from_bytes(&bytes).unwrap();

    assert_eq!(read.lift_spread(), Some(&spread));
    assert_eq!(spread.strips(Lifting::Pull, 1), [32767.0, 0.0, 32767.0]);
    assert_eq!(FlightData::from_bytes(&bytes[..bytes.len() - 1]).err(), Some(ReadError::Damaged));
}

#[test]
fn goes_straight_between_what_it_holds_and_no_further() {
    let data = data();
    let aft = |mach: f32| data.row(mach, 0.0)[Channel::Aft as usize];

    assert_eq!((aft(0.0), aft(0.5), aft(2.0)), (1.0, 1.5, 3.0));
    assert_eq!((aft(-1.0), aft(9.0)), (1.0, 3.0));
    assert_eq!(data.row(0.0, 0.25)[Channel::Up as usize], 10.0);
    assert_eq!(data.row(0.0, 7.0)[Channel::Up as usize], 40.0);
}

#[test]
fn refuses_what_is_no_file_of_it() {
    let bytes = data().to_bytes();
    let mut newer = bytes.clone();
    let mut endless = bytes.clone();

    newer[4] = 9;
    endless[14..18].copy_from_slice(&f32::NAN.to_le_bytes());

    assert!(matches!(FlightData::from_bytes(b"glTF and more"), Err(ReadError::NotFlightData)));
    assert!(matches!(FlightData::from_bytes(&newer), Err(ReadError::OtherVersion(9))));
    assert!(FlightData::from_bytes(&endless).is_err());

    for end in [0, 3, 7, 11, 80, bytes.len() - 1] {
        assert!(FlightData::from_bytes(&bytes[..end]).is_err(), "cut at {end}");
    }
}

#[test]
fn pushes_as_the_air_and_the_controls_say() {
    let data = data();
    let still = data.push(&air(), &Controls::default());
    let braked = data.push(&air(), &Controls { airbrake: 1.0, ..Controls::default() });

    assert_eq!(still.force, [0.0, 0.0, 50.0]);
    assert_eq!(braked.force[2], 200.0);

    // The crossflow grows with the square of the slip, and pushes left
    let slipping = data.push(&Air { sideslip_sine: 0.5, ..air() }, &Controls::default());
    let right = Channel::SlipRight as usize as f32 * 0.5 - 0.25 * 5.0;

    assert!((slipping.force[0] - 50.0 * right).abs() < 1e-3, "{slipping:?}");
}

#[test]
fn moves_a_moment_to_another_centre_of_mass() {
    let push = Push { force: [0.0, 100.0, 0.0], moment: [10.0, 0.0, 0.0] };

    // Lift ahead of a centre of mass further aft turns the nose up
    assert_eq!(push.about([0.0, 0.0, 2.0]).moment, [210.0, 0.0, 0.0]);
    // and lift at the left of one turns the right wing down
    assert_eq!(push.about([1.0, 0.0, 0.0]).moment, [10.0, 0.0, -100.0]);
}
