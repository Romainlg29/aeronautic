use aeronautic_airframe::{Attachment, Error, Frame, Model, State, read_states};
use aeronautic_blind_spot_capture::capture::{Settings, capture};
use aeronautic_blind_spot_capture::report::Report;
use aeronautic_blind_spot_capture::scene::{Airframe, Scene};
use aeronautic_blind_spot_capture::sensors::{Sensor, read_sensors, sensors_of};
use clap::Parser;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Instant;

/// How many of the parts in a sensor's way to name.
const PARTS_NAMED: usize = 4;
/// Of all directions. A sensor that sees less is likely under the skin.
const LEAST_SEEN: f32 = 0.01;

/// Captures what an aircraft's own airframe hides from its pilot, its radar or its missile
/// warning, from its 3D model.
///
/// It needs no GPU, and takes about a second. Without --sensors, it takes those of the
/// model's rig: the pilot at the node whose extras have vr_anchor seated_eye, and one for
/// each sensor_type with a fov_deg_hint.
///
/// Example: blind-spot-capture jet.glb --output jet.blind --play ANIM_Gear_Retract=1
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb
    model: PathBuf,
    /// The .blind file to write [default: the model's name]
    #[arg(short, long)]
    output: Option<PathBuf>,
    /// A JSON list of who looks, and from where [default: what the model's rig says]
    #[arg(long)]
    sensors: Option<PathBuf>,
    /// Plays a clip to a part of its length, as ANIM_Gear_Retract=1. May be repeated
    #[arg(long, value_parser = parse_play)]
    play: Vec<(String, f32)>,
    /// Leaves out nodes and what is below them, as 'CKPT_*'. May be repeated
    #[arg(long)]
    without: Vec<String>,
    /// Leaves out a material. May be repeated
    #[arg(long)]
    without_material: Vec<String>,
    /// Keeps parts whose extras say visible_default: false or on_ground: true
    #[arg(long)]
    keep_hidden: bool,
    /// Hangs a part of another model from a node, as HP_L=stores.glb#STORE_Pylon. May be
    /// repeated
    #[arg(long)]
    attach: Vec<Attachment>,
    /// A JSON list of states to capture into the one file, as radar-capture's
    #[arg(long)]
    states: Option<PathBuf>,
    /// Where the nose points in the model
    #[arg(long, value_parser = parse_vector, default_value = "0,0,-1", allow_hyphen_values = true)]
    forward: glam::Vec3,
    #[arg(long, value_parser = parse_vector, default_value = "0,1,0", allow_hyphen_values = true)]
    up: glam::Vec3,
    /// Metres to one unit of the model
    #[arg(long, default_value_t = 1.0)]
    meters_per_unit: f32,
    /// Entries along the side of a square of directions: 65 are 1.4° apart
    #[arg(long, default_value_t = 65, value_parser = clap::value_parser!(u16).range(2..))]
    side: u16,
    /// Rays to an entry, along each side of what it stands for
    #[arg(long, default_value_t = 4, value_parser = clap::value_parser!(u8).range(1..))]
    rays: u8,
}

fn main() -> ExitCode {
    match run(Arguments::parse()) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("error: {error}");
            ExitCode::FAILURE
        }
    }
}

fn run(arguments: Arguments) -> Result<(), Error> {
    let started = Instant::now();
    let settings = Settings { side: arguments.side.into(), rays_across: arguments.rays.into() };
    let output = arguments.output.clone().unwrap_or_else(|| arguments.model.with_extension("blind"));
    let states = match &arguments.states {
        Some(path) => read_states(path)?,
        None => vec![State { name: "clean".into(), ..State::default() }],
    };
    let listed = arguments.sensors.as_deref().map(read_sensors).transpose()?;
    let airframe = airframe(arguments)?;
    let sensors = listed.unwrap_or_else(|| sensors_of(&airframe.model));

    if sensors.is_empty() {
        return Err(Error::new("the model's rig has no sensor. List who looks in a file, for --sensors"));
    }
    let scenes = airframe.scenes(&states, &sensors)?;
    let state_names: Vec<_> = states.iter().map(|state| state.name.as_str()).collect();
    let sensor_names: Vec<_> = sensors.iter().map(|sensor| sensor.name.as_str()).collect();
    let bytes = capture(&scenes, &state_names, &sensor_names, &settings);

    std::fs::write(&output, &bytes).map_err(|error| Error::new(format!("{}: {error}", output.display())))?;
    for (state, scene) in state_names.iter().zip(&scenes) {
        println!("{state}: {} triangles", scene.parts.len());
        describe(scene, &sensors);
    }
    println!("{}: {} bytes in {:.1} s", output.display(), bytes.len(), started.elapsed().as_secs_f32());

    Ok(())
}

fn describe(scene: &Scene, sensors: &[Sensor]) {
    for (sensor, view) in sensors.iter().zip(&scene.views) {
        if view.eyes.is_empty() {
            println!("  {}: not there", sensor.name);
            continue;
        }
        let report = Report::new(scene, view);
        let parts: Vec<_> = report
            .parts
            .iter()
            .take(PARTS_NAMED)
            .map(|([name, material], part)| format!("{name} ({material}) {:.1} %", part * 100.0))
            .collect();

        println!(
            "  {}: sees {:.1} % of all directions, and the airframe hides {:.1} %: {}",
            sensor.name,
            report.seen * 100.0,
            report.hidden * 100.0,
            parts.join(", ")
        );
        if report.seen < LEAST_SEEN {
            eprintln!(
                "warning: {} sees next to nothing. Move it out of the skin with offsetMeters, or name what it sees through in \"through\"",
                sensor.name
            );
        }
    }
}

fn airframe(arguments: Arguments) -> Result<Airframe, Error> {
    Ok(Airframe {
        model: Model::open(&arguments.model)?,
        common: State {
            play: BTreeMap::from_iter(arguments.play),
            without: arguments.without,
            attach: arguments.attach,
            ..State::default()
        },
        without_materials: arguments.without_material,
        keeps_hidden: arguments.keep_hidden,
        frame: Frame {
            forward: arguments.forward,
            up: arguments.up,
            meters_per_unit: arguments.meters_per_unit,
            ..Frame::default()
        },
    })
}

fn parse_play(text: &str) -> Result<(String, f32), String> {
    let (clip, part) = text.split_once('=').unwrap_or((text, "1"));

    match part.parse() {
        Ok(part) if (0.0..=1.0).contains(&part) => Ok((clip.into(), part)),
        _ => Err("pass a clip and a part of it from 0 to 1, as ANIM_Gear_Retract=1".into()),
    }
}

fn parse_vector(text: &str) -> Result<glam::Vec3, String> {
    let numbers: Option<Vec<f32>> = text.split(',').map(|number| number.trim().parse().ok()).collect();

    match numbers.and_then(|numbers| <[f32; 3]>::try_from(numbers).ok()) {
        Some(numbers) if numbers != [0.0; 3] => Ok(numbers.into()),
        _ => Err("pass three numbers, as 0,0,-1".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use clap::CommandFactory;

    #[test]
    fn takes_its_own_example() {
        Arguments::command().debug_assert();
        let arguments = Arguments::parse_from(
            "blind-spot-capture jet.glb --output jet.blind --sensors sensors.json --play ANIM_Gear_Retract=1"
                .split(' '),
        );

        assert_eq!(arguments.play, [("ANIM_Gear_Retract".into(), 1.0)]);
        assert_eq!(arguments.side, 65);
    }
}
