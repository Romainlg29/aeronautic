//! What a capture found, in words and tables.
use aeronautic_flight_capture::{Captured, Change, Drags, MovingPart};
use aeronautic_flight_data::{Addition, AirflowShape, Channel, FlightData};

pub fn parts(found: &[MovingPart]) {
    for part in found {
        println!(
            "part    {:?} {:?}, {:.2} m², turns {:.0}°",
            part.kind,
            part.hand,
            part.area(),
            part.throw_radians.to_degrees()
        );
    }
}

pub fn shape(captured: &Captured) {
    let wing = &captured.wing;

    println!(
        "wing    span {:.2} m, area {:.1} m², sweep {:.1}°, {:.1} % thick",
        wing.span_meters,
        wing.area(),
        wing.sweep_radians.to_degrees(),
        wing.thickness * 100.0
    );
    println!(
        "body    length {:.2} m, largest section {:.2} m²",
        captured.body.length_meters, captured.body.cross_section_square_meters
    );
    for fins in &captured.fins {
        println!(
            "fins    {}, {:.2} m² each, {} and leaning {:.0}°",
            fins.count,
            fins.area(),
            if fins.up > 0.0 { "standing" } else { "hanging" },
            fins.cant_radians.to_degrees()
        );
    }
    if captured.fins.is_empty() {
        println!("fins    none");
    }
    if !captured.has_own_parts {
        println!("part    none found: elevons, ailerons or a rudder were assumed");
    }
}

/// What a file holds, as the coefficients that aerodynamics are told in.
pub fn data(data: &FlightData) {
    let reference = &data.reference;
    let (area, chord, span) =
        (reference.wing_area_square_meters, reference.chord_meters, reference.span_meters);
    let small = 2.5_f32.to_radians();

    println!(
        "over    wing area {area:.1} m², chord {chord:.2} m, span {span:.2} m; stalls from {:.0}°",
        reference.stall_radians.to_degrees()
    );
    println!("\n Mach  lift/rad  centre  drag   nose up  roll    nose right   (centre: chords aft");
    println!("                         alone  by stick by stick into wind    of the centre of mass)");

    for &mach in data.machs() {
        let (still, lifting) = (data.row(mach, 0.0), data.row(mach, small));
        let more = |channel: Channel| lifting[channel as usize] - still[channel as usize];
        let up = more(Channel::Up);
        let at = |channel: Channel| still[channel as usize];

        println!(
            "{mach:5.2}  {:8.2}  {:6.3}  {:.4}  {:7.3}  {:6.3}  {:8.3}",
            up / area / small,
            -more(Channel::NoseUp) / up / chord,
            at(Channel::Aft) / area,
            at(Channel::PullNoseUp) / area / chord,
            -at(Channel::RollWingUp) / area / span,
            -at(Channel::SlipNoseLeft) / area / span,
        );
    }

    let has_leading = reference.leading_edge_flap_radians > 0.0;
    let leading = if has_leading { "with leading-edge flaps, " } else { "" };

    println!("\n Angle  lift   drag   ({leading}Mach 0.6)");

    for degrees in [0.0_f32, 5.0, 10.0, 15.0, 20.0, 25.0, 30.0, 35.0, 40.0, 60.0, 90.0] {
        let row = data.row(0.6, degrees.to_radians());
        let (sine, cosine) = degrees.to_radians().sin_cos();
        let down = data.leading_edge_flaps(degrees.to_radians(), 0.0);
        let of = |still: Channel, line: Channel, square: Channel| {
            (row[still as usize] + down * (row[line as usize] + down * row[square as usize])) / area
        };
        let up = of(Channel::Up, Channel::LeadingUp, Channel::LeadingSquareUp);
        let aft = of(Channel::Aft, Channel::LeadingAft, Channel::LeadingSquareAft);

        println!("{degrees:5.0}°  {:5.2}  {:6.3}", up * cosine - aft * sine, up * sine + aft * cosine);
    }

    airflow(data);

    let additions: Vec<&Addition> = data.gear().into_iter().chain(data.additions()).collect();

    if additions.is_empty() {
        return;
    }

    let wide = additions.iter().map(|addition| addition.name.len()).fold(10, usize::max);

    println!("\n {:wide$}  drag, m²                           pushed left  up, m²  mass, kg", "Added");
    println!(" {:wide$}  slow    Mach 0.9  Mach 1.2  Mach 2   for the sine of the angle", "");

    for addition in additions {
        let drag = |mach: f32| {
            let nearest = |one: &&f32, two: &&f32| (**one - mach).abs().total_cmp(&(**two - mach).abs());
            let step = data.machs().iter().enumerate().min_by(|one, two| nearest(&one.1, &two.1));

            step.map_or(0.0, |(step, _)| addition.drag_square_meters[step])
        };

        println!(
            " {:wide$}  {:6.3}  {:8.3}  {:8.3}  {:6.3}   {:11.2}  {:5.2}  {:8.0}",
            addition.name,
            drag(0.0),
            drag(0.9),
            drag(1.2),
            drag(2.0),
            addition.side_square_meters,
            addition.up_square_meters,
            addition.mass_kilograms
        );
    }
}

/// What the wind makes noise on.
fn airflow(data: &FlightData) {
    let Some(airflow) = data.airflow() else { return };

    println!("\n The wind is heard on");

    for part in &airflow.parts {
        let shape = match part.shape {
            AirflowShape::Surface { area_square_meters, chord_meters, lean_radians } => format!(
                "a surface of {area_square_meters:.1} m², chord {chord_meters:.2} m, leaning {:.0}°",
                lean_radians.to_degrees()
            ),
            AirflowShape::Flaps { area_square_meters, chord_meters, throw_radians } => format!(
                "flaps of {area_square_meters:.1} m², chord {chord_meters:.2} m, down {:.0}°",
                throw_radians.to_degrees()
            ),
            AirflowShape::Wheels { count, diameter_meters } => {
                format!("a leg's wheels, {count:.0} of {diameter_meters:.2} m")
            }
            AirflowShape::Leg { length_meters, .. } => format!("a leg, {length_meters:.2} m of it out"),
            AirflowShape::Opening { length_meters, width_meters, depth_meters } => format!(
                "an opening {length_meters:.2} m long, {width_meters:.2} m wide and {depth_meters:.2} m deep"
            ),
        };

        println!(" {:10}  {shape}", part.with.as_deref().unwrap_or("always"));
    }
}

/// Where the drag of what may be added comes from.
pub fn additions(changes: &[Change], drags: &[Drags]) {
    for (Change { name, .. }, Drags { wheels, struts, bluff, skin, holes }) in changes.iter().zip(drags) {
        println!(
            "added   {name}: wheels {wheels:.3}, struts {struts:.3}, bluff {bluff:.3}, skin {skin:.3}, holes {holes:.3} m²"
        );
    }
}
