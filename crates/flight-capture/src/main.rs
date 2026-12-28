use aeronautic_airframe::{Frame, Mesh, Model, Selection};
use aeronautic_flight_capture::{Captured, Inlet, MovingPart, Settings, capture, find_parts, own_axes};
use aeronautic_flight_data::{Channel, FlightData};
use clap::Parser;
use glam::{DVec3, Vec3};
use std::error::Error;
use std::path::PathBuf;

/// Works out how an aircraft flies from its 3D model, for a flight model to fly it by.
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb. Or a captured .flight, to print what it holds
    model: PathBuf,

    /// Where to write it. By default beside the model, as .flight
    #[arg(long, short)]
    output: Option<PathBuf>,

    /// Pose the model by a clip, as ANIM_Gear_Retract=1 for its last frame. Repeatable
    #[arg(long, value_name = "CLIP=FRACTION", value_parser = clip_fraction)]
    play: Vec<(String, f32)>,

    /// Leave out these nodes and what is below them. * stands for anything. Repeatable
    #[arg(long, value_name = "PATTERN")]
    without: Vec<String>,

    /// Leave out what these materials cover. Repeatable
    #[arg(long, value_name = "PATTERN")]
    without_material: Vec<String>,

    /// Keep the nodes that the model hides by default (visible_default in its extras)
    #[arg(long)]
    keep_hidden: bool,

    /// Which way it flies in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,0,-1", allow_hyphen_values = true)]
    forward: Vec3,

    /// Which way is up in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,1,0", allow_hyphen_values = true)]
    up: Vec3,

    /// The centre of mass in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,0,0", allow_hyphen_values = true)]
    centre_of_mass: Vec3,

    /// How sharp the wing's leading edge is, 0 to 1. A rounder one costs less to pull with
    #[arg(long, default_value_t = 1.0, value_parser = share)]
    sharpness: f64,

    /// The equivalent friction of its skin: 0.0035 for a fighter, 0.0026 for an airliner
    #[arg(long, default_value_t = 0.0035)]
    friction: f64,

    /// The area of the air that its engines swallow, square metres, which makes no waves
    #[arg(long, default_value_t = 0.0)]
    inlet_area: f64,

    /// How far aft of the model's origin that goes in, metres
    #[arg(long, default_value_t = 0.0, allow_hyphen_values = true)]
    inlet_at: f64,
}

fn clip_fraction(text: &str) -> Result<(String, f32), String> {
    let (clip, fraction) = text.rsplit_once('=').ok_or("write it as CLIP=1")?;

    Ok((clip.to_owned(), share(fraction)? as f32))
}

fn share(text: &str) -> Result<f64, String> {
    let value: f64 = text.parse().map_err(|_| format!("{text} is not a number from 0 to 1"))?;

    if (0.0..=1.0).contains(&value) { Ok(value) } else { Err(format!("{value} is not from 0 to 1")) }
}

fn vector(text: &str) -> Result<Vec3, String> {
    let values: Vec<f32> = text
        .split(',')
        .map(|value| value.trim().parse().map_err(|_| format!("{value} is not a number")))
        .collect::<Result<_, _>>()?;

    <[f32; 3]>::try_from(values).map(Vec3::from).map_err(|_| "write it as three numbers: 0,0,-1".to_owned())
}

/// Nodes that the model says are not of the aircraft in flight.
fn grounded(model: &Model, are_hidden_kept: bool) -> Vec<String> {
    let is_left_out = |extras: &serde_json::Value| {
        extras.get("on_ground") == Some(&true.into())
            || (!are_hidden_kept && extras.get("visible_default") == Some(&false.into()))
    };

    model.nodes.iter().filter(|node| is_left_out(&node.extras)).map(|node| node.name.clone()).collect()
}

fn read_mesh(model: &Model, arguments: &Arguments, frame: &Frame) -> Result<Mesh, Box<dyn Error>> {
    let mut pose = model.rest_pose();

    for (clip, fraction) in &arguments.play {
        pose.play(model, clip, *fraction)?;
    }

    let selection = Selection::everything()
        .without_nodes(&arguments.without)
        .without_materials(&arguments.without_material);
    let names: Vec<&str> = model
        .nodes
        .iter()
        .map(|node| node.name.as_str())
        .chain(model.materials.iter().map(|material| material.name.as_str()))
        .collect();

    for pattern in selection.unmatched(&names) {
        eprintln!("warning: nothing in the model is called {pattern}");
    }

    let selection = selection.without_nodes(grounded(model, arguments.keep_hidden));

    Ok(model.mesh(&pose, &selection, frame))
}

fn describe_parts(parts: &[MovingPart]) {
    for part in parts {
        println!(
            "part    {:?} {:?}, {:.2} m², turns {:.0}°",
            part.kind,
            part.hand,
            part.area(),
            part.throw_radians.to_degrees()
        );
    }
}

fn describe_shape(captured: &Captured) {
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
    match captured.fins {
        Some(fins) => println!(
            "fins    {}, {:.2} m² each, leaning {:.0}°",
            fins.count,
            fins.area(),
            fins.cant_radians.to_degrees()
        ),
        None => println!("fins    none"),
    }
    if !captured.has_own_parts {
        println!("part    none found: elevons, ailerons or a rudder were assumed");
    }
}

/// What a file holds, as the coefficients that aerodynamics are told in.
fn describe(data: &FlightData) {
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
        let up = lifting[Channel::Up as usize];
        let at = |channel: Channel| still[channel as usize];

        println!(
            "{mach:5.2}  {:8.2}  {:6.3}  {:.4}  {:7.3}  {:6.3}  {:8.3}",
            up / area / small,
            -lifting[Channel::NoseUp as usize] / up / chord,
            at(Channel::Aft) / area,
            at(Channel::PullNoseUp) / area / chord,
            -at(Channel::RollWingUp) / area / span,
            -at(Channel::SlipNoseLeft) / area / span,
        );
    }

    println!("\n Angle  lift   drag   (Mach 0.6)");

    for degrees in [0.0_f32, 5.0, 10.0, 15.0, 20.0, 25.0, 30.0, 35.0, 40.0, 60.0, 90.0] {
        let row = data.row(0.6, degrees.to_radians());
        let (sine, cosine) = degrees.to_radians().sin_cos();
        let (up, aft) = (row[Channel::Up as usize] / area, row[Channel::Aft as usize] / area);

        println!("{degrees:5.0}°  {:5.2}  {:6.3}", up * cosine - aft * sine, up * sine + aft * cosine);
    }
}

fn main() -> Result<(), Box<dyn Error>> {
    let arguments = Arguments::parse();
    let bytes = std::fs::read(&arguments.model)
        .map_err(|error| format!("cannot read {}: {error}", arguments.model.display()))?;

    if let Ok(data) = FlightData::from_bytes(&bytes) {
        describe(&data);

        return Ok(());
    }

    let model = Model::parse(&bytes).map_err(|error| format!("{}: {error}", arguments.model.display()))?;
    let frame = Frame { forward: arguments.forward, up: arguments.up, ..Frame::default() };
    let mesh = read_mesh(&model, &arguments, &frame)?;
    let parts = find_parts(&model, &mesh);
    let centre = frame.to_canonical().transform_point3(arguments.centre_of_mass).as_dvec3();
    let captured = capture(
        &own_axes(&mesh),
        &parts,
        Settings {
            centre_of_mass: DVec3::new(-centre.z, centre.y, centre.x),
            sharpness: arguments.sharpness,
            friction: arguments.friction,
            inlet: Inlet { area_square_meters: arguments.inlet_area, at_meters: arguments.inlet_at },
        },
    )?;
    let output = arguments.output.unwrap_or_else(|| arguments.model.with_extension("flight"));
    let file = captured.data.to_bytes();

    std::fs::write(&output, &file).map_err(|error| format!("cannot write {}: {error}", output.display()))?;
    describe_parts(&parts);
    describe_shape(&captured);
    describe(&captured.data);
    println!("\n{}: {} bytes", output.display(), file.len());

    Ok(())
}
