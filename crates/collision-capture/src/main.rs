use aeronautic_airframe::{Attachment, Frame, Mesh, Model, Selection, State, read_states};
use aeronautic_collision_capture::{Addition, Settings, capture, find_wheels, fit, wheel_triangles};
use aeronautic_collision_shape::{self as shape, CollisionShape};
use aeronautic_flight_capture::{GEAR, Piece, Triangle, change, own_axes};
use clap::Parser;
use glam::Vec3;
use std::error::Error;
use std::path::PathBuf;

/// Works out from an aircraft's 3D model what of it touches the ground and what it runs into.
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb. Or a captured .collision, to print what it holds
    model: PathBuf,

    /// Where to write it. By default beside the model, as .collision
    #[arg(long, short)]
    output: Option<PathBuf>,

    /// Pose the model by a clip, as ANIM_Gear_Retract=1 for its last frame. Repeatable
    #[arg(long, value_name = "CLIP=FRACTION", value_parser = clip_fraction)]
    play: Vec<(String, f32)>,

    /// Leave out these nodes and what is below them, as a rotor's blades. * stands for
    /// anything. Repeatable
    #[arg(long, value_name = "PATTERN")]
    without: Vec<String>,

    /// Leave out what these materials cover. Repeatable
    #[arg(long, value_name = "PATTERN")]
    without_material: Vec<String>,

    /// Hang a part of another model from a node, as HP_L=stores.glb#STORE_Pylon, for good:
    /// what comes and goes belongs in --states. Repeatable
    #[arg(long, value_name = "NODE=MODEL#PART")]
    attach: Vec<Attachment>,

    /// A JSON list of what may be open or carried, the same as flight-capture's. The gear
    /// is measured without it, if --play raises it
    #[arg(long, value_name = "FILE")]
    states: Option<PathBuf>,

    /// The nodes that its wheels are, if they are not called after a tire or a wheel. Repeatable
    #[arg(long, value_name = "PATTERN")]
    wheel: Vec<String>,

    /// Keep the nodes that the model hides by default (visible_default in its extras)
    #[arg(long)]
    keep_hidden: bool,

    /// Which way it flies in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,0,-1", allow_hyphen_values = true)]
    forward: Vec3,

    /// Which way is up in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,1,0", allow_hyphen_values = true)]
    up: Vec3,

    /// The most convex hulls of the clean aircraft. More follow it closer, and cost a
    /// physics engine more
    #[arg(long, default_value_t = Settings::default().hulls)]
    hulls: usize,

    /// The most corners of each hull, to 255
    #[arg(long, default_value_t = Settings::default().vertices)]
    vertices: usize,

    /// How far of the skin may be left out of a hull, metres
    #[arg(long, default_value_t = Settings::default().tolerance_meters)]
    tolerance: f64,
}

type Failure = Box<dyn Error>;

fn clip_fraction(text: &str) -> Result<(String, f32), String> {
    let (clip, fraction) = text.rsplit_once('=').ok_or("write it as CLIP=1")?;
    let fraction = fraction.parse().map_err(|_| format!("{fraction} is not a number from 0 to 1"))?;

    Ok((clip.to_owned(), fraction))
}

fn vector(text: &str) -> Result<Vec3, String> {
    let values: Vec<f32> = text
        .split(',')
        .map(|value| value.trim().parse().map_err(|_| format!("{value} is not a number")))
        .collect::<Result<_, _>>()?;

    <[f32; 3]>::try_from(values).map(Vec3::from).map_err(|_| "write it as three numbers: 0,0,-1".to_owned())
}

impl Arguments {
    /// The aircraft in one state on top of what all have, and the model that is of.
    fn mesh(&self, model: &Model, state: &State) -> Result<(Model, Mesh), Failure> {
        let common = State {
            play: self.play.iter().cloned().collect(),
            attach: self.attach.clone(),
            ..State::default()
        };
        let (model, pose) = model.in_states(&[&common, state])?;
        let selection = Selection::everything()
            .without_nodes(self.without.iter().chain(&state.without))
            .without_materials(&self.without_material);

        for pattern in selection.unmatched(&model) {
            eprintln!("warning: nothing in the model is called {pattern}");
        }

        let selection = if self.keep_hidden { selection } else { selection.without_hidden(&model) };
        let frame = Frame { forward: self.forward, up: self.up, ..Frame::default() };
        let mesh = model.mesh(&pose, &selection, &frame);

        Ok((model, mesh))
    }

    /// What is asked for, and the gear down, if a clip that has it up is played.
    fn states(&self) -> Result<Vec<State>, Failure> {
        let mut states = self.states.as_deref().map(read_states).transpose()?.unwrap_or_default();

        states.retain(|state| *state != State { name: state.name.clone(), ..State::default() });

        if let Some((clip, fraction)) = self.play.iter().find(|(clip, _)| clip.to_lowercase().contains(GEAR))
            && !states.iter().any(|state| state.name == GEAR)
        {
            let play = [(clip.clone(), 1.0 - fraction.round())].into();

            states.push(State { name: GEAR.into(), play, ..State::default() });
        }

        Ok(states)
    }

    fn measure(&self, model: &Model) -> Result<(CollisionShape, Vec<Triangle>), Failure> {
        let (clean_model, clean) = self.mesh(model, &State::default())?;
        let mut standing = wheel_triangles(&clean_model, &clean, &self.wheel);
        let mut additions: Vec<Addition> = Vec::new();

        for state in self.states()? {
            let named = |error: &dyn std::fmt::Display| format!("state {:?}: {error}", state.name);
            let (model, mesh) = self.mesh(model, &state).map_err(|error| named(&error))?;

            if state.name == GEAR {
                standing = wheel_triangles(&model, &mesh, &self.wheel);
            }
            additions.push(change(&state.name, &model, &clean, &mesh).map_err(|error| named(&error))?);
        }

        let wheels = find_wheels(&standing);

        if wheels.is_empty() {
            eprintln!("warning: found no wheels. Say which nodes they are with --wheel, if it has any");
        }

        let settings =
            Settings { hulls: self.hulls, vertices: self.vertices, tolerance_meters: self.tolerance };
        let captured = capture(&pieces(&clean_model, &clean), &additions, wheels, GEAR, settings)?;

        Ok((captured, own_axes(&clean)))
    }
}

/// Each node of the model and what is of it.
fn pieces(model: &Model, mesh: &Mesh) -> Vec<Piece> {
    // A mesh without a name is part of what is above it
    let name = |node: usize| model.lineage(node).find(|name| !name.is_empty()).unwrap_or_default().to_owned();
    let mut pieces: Vec<Piece> =
        (0..model.nodes.len()).map(|node| Piece { name: name(node), triangles: Vec::new() }).collect();

    for (triangle, corners) in mesh.triangles.iter().zip(own_axes(mesh)) {
        pieces[triangle.node as usize].triangles.push(corners);
    }
    pieces.retain(|piece| !piece.triangles.is_empty());

    pieces
}

fn describe_state(state: &shape::State) {
    let name = if state.name.is_empty() { "clean" } else { &state.name };
    let corners: usize = state.hulls.iter().map(|hull| hull.vertices.len()).sum();

    println!("{name}: {} hulls of {corners} corners, {} points", state.hulls.len(), state.points.len());
}

fn describe(captured: &CollisionShape) {
    let degrees =
        |angle: Option<f32>| angle.map_or("never".to_owned(), |angle| format!("{:.1}°", angle.to_degrees()));

    describe_state(captured.clean());
    captured.additions().iter().for_each(describe_state);

    for wheel in &captured.wheels {
        let [right, up, aft] = wheel.at_meters;

        println!(
            "wheel: {right:.2} m right, {up:.2} up, {aft:.2} aft, radius {:.3}, {} tires over {:.2} m",
            wheel.radius_meters, wheel.tires, wheel.width_meters
        );
    }
    println!("tail strikes: {}", degrees(captured.tail_strike_radians));
    println!("wing strikes: {}", degrees(captured.wing_strike_radians));

    // What a belly landing meets first
    let mut points: Vec<_> = captured.clean().points.iter().collect();

    points.sort_by(|one, two| one.at_meters[1].total_cmp(&two.at_meters[1]));
    for point in points.iter().take(6) {
        let [right, up, aft] = point.at_meters;

        println!("low point: {right:.2} m right, {up:.2} up, {aft:.2} aft, {}", point.part);
    }
}

fn main() -> Result<(), Failure> {
    let arguments = Arguments::parse();
    let bytes = std::fs::read(&arguments.model)
        .map_err(|error| format!("cannot read {}: {error}", arguments.model.display()))?;

    if let Ok(captured) = CollisionShape::from_bytes(&bytes) {
        describe(&captured);

        return Ok(());
    }

    let model = Model::parse(&bytes).map_err(|error| format!("{}: {error}", arguments.model.display()))?;
    let (captured, skin) = arguments.measure(&model)?;
    let output = arguments.output.clone().unwrap_or_else(|| arguments.model.with_extension("collision"));
    let file = captured.to_bytes();
    let fit = fit(&captured.clean().hulls, &skin);

    std::fs::write(&output, &file).map_err(|error| format!("cannot write {}: {error}", output.display()))?;
    describe(&captured);
    println!(
        "skin under the hulls: {:.0} mm or less over half of them, {:.0} over nine tenths",
        fit.median_meters * 1000.0,
        fit.most_meters * 1000.0
    );
    println!("\n{}: {} bytes", output.display(), file.len());

    Ok(())
}
