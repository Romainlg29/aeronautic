mod describe;

use aeronautic_airframe::{Attachment, Frame, Mesh, Model, Selection, State, read_states};
use aeronautic_flight_capture::{
    Change, GEAR, Inlet, Settings, at_once, capture, change, find_parts, own_axes,
};
use aeronautic_flight_data::FlightData;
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

    /// Hang a part of another model from a node, as HP_L=stores.glb#STORE_Pylon, for good:
    /// what comes and goes belongs in --states. Repeatable
    #[arg(long, value_name = "NODE=MODEL#PART")]
    attach: Vec<Attachment>,

    /// A JSON list of what may be open or carried, each with a name and its own play and
    /// attach, as radar-capture reads, and its massKilograms. The gear is measured without it, if --play raises it
    #[arg(long, value_name = "FILE")]
    states: Option<PathBuf>,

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

    /// How sharp the wing's leading edge is, 0 to 1. A thin fighter's is 0.5: a
    /// rounder one costs less to pull with
    #[arg(long, default_value_t = 0.5, value_parser = share)]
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

type Failure = Box<dyn Error>;

impl Arguments {
    fn frame(&self) -> Frame {
        Frame { forward: self.forward, up: self.up, ..Frame::default() }
    }

    fn settings(&self) -> Settings {
        let centre = self.frame().to_canonical().transform_point3(self.centre_of_mass).as_dvec3();

        Settings {
            centre_of_mass: DVec3::new(-centre.z, centre.y, centre.x),
            sharpness: self.sharpness,
            friction: self.friction,
            inlet: Inlet { area_square_meters: self.inlet_area, at_meters: self.inlet_at },
        }
    }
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

/// The aircraft in one state on top of what all have, and the model that is of.
fn read_mesh(
    model: &Model,
    common: &State,
    state: &State,
    arguments: &Arguments,
) -> Result<(Model, Mesh), Failure> {
    let (model, pose) = model.in_states(&[common, state])?;
    let selection = Selection::everything()
        .without_nodes(common.without.iter().chain(&state.without))
        .without_materials(&arguments.without_material);

    for pattern in selection.unmatched(&model) {
        eprintln!("warning: nothing in the model is called {pattern}");
    }

    let selection = if arguments.keep_hidden { selection } else { selection.without_hidden(&model) };
    let mesh = model.mesh(&pose, &selection, &arguments.frame());

    Ok((model, mesh))
}

/// The states of the aircraft to measure besides the clean one: those that are asked for,
/// and its gear down, if a clip that has it up was played.
fn states(common: &State, arguments: &Arguments) -> Result<Vec<State>, Failure> {
    let mut states = arguments.states.as_deref().map(read_states).transpose()?.unwrap_or_default();

    states.retain(|state| *state != State { name: state.name.clone(), ..State::default() });

    let gear = common.play.iter().find(|(clip, _)| clip.to_lowercase().contains(GEAR));

    if let Some((clip, fraction)) = gear
        && !states.iter().any(|state| state.name == GEAR)
    {
        let play = [(clip.clone(), 1.0 - fraction.round())].into();

        states.push(State { name: GEAR.into(), play, ..State::default() });
    }

    Ok(states)
}

fn main() -> Result<(), Failure> {
    let arguments = Arguments::parse();
    let bytes = std::fs::read(&arguments.model)
        .map_err(|error| format!("cannot read {}: {error}", arguments.model.display()))?;

    if let Ok(data) = FlightData::from_bytes(&bytes) {
        describe::data(&data);

        return Ok(());
    }

    let model = Model::parse(&bytes).map_err(|error| format!("{}: {error}", arguments.model.display()))?;
    let common = State {
        name: String::new(),
        play: arguments.play.iter().cloned().collect(),
        without: arguments.without.clone(),
        attach: arguments.attach.clone(),
        ..State::default()
    };
    let (clean_model, clean) = read_mesh(&model, &common, &State::default(), &arguments)?;
    let parts = find_parts(&clean_model, &clean);
    let changes = at_once(&states(&common, &arguments)?, |state| -> Result<Change, String> {
        let named = |error: &dyn std::fmt::Display| format!("state {:?}: {error}", state.name);
        let (model, mesh) = read_mesh(&model, &common, state, &arguments).map_err(|error| named(&error))?;

        let change = change(&state.name, &model, &clean, &mesh).map_err(|error| named(&error))?;

        Ok(Change { mass_kilograms: f64::from(state.mass_kilograms), ..change })
    })
    .into_iter()
    .collect::<Result<Vec<_>, String>>()?;
    let captured = capture(&own_axes(&clean), &parts, &changes, arguments.settings())?;
    let output = arguments.output.unwrap_or_else(|| arguments.model.with_extension("flight"));
    let file = captured.data.to_bytes();

    std::fs::write(&output, &file).map_err(|error| format!("cannot write {}: {error}", output.display()))?;
    describe::parts(&parts);
    describe::shape(&captured);
    describe::additions(&changes, &captured.drags);
    describe::data(&captured.data);
    println!("\n{}: {} bytes", output.display(), file.len());

    Ok(())
}
