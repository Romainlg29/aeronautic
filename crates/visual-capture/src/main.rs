use aeronautic_airframe::{Attachment, Error, Frame, Model, State, read_states};
use aeronautic_visual_capture::capture::{Settings, capture};
use aeronautic_visual_capture::states::{Airframe, Paint};
use clap::Parser;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Instant;

/// Captures how an aircraft looks to the eye, from every side, from its 3D model: how large
/// it is, and how it sends light back.
///
/// It needs no GPU, and takes seconds. The sun, the sky and the haze are asked for when the
/// file is read, so one capture serves them all.
///
/// Example: visual-capture jet.glb --output jet.visual --play ANIM_Gear_Retract=1
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb
    model: PathBuf,
    /// The .visual file to write [default: the model's name]
    #[arg(short, long)]
    output: Option<PathBuf>,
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
    /// How much light a material sends back, 0 for black to 1 for white, as '*Grey*=0.3'. May
    /// be repeated [default: its color, where no texture has it]
    #[arg(long, value_parser = parse_paint)]
    paint: Vec<Paint>,
    /// How much the materials send back whose color is in a texture, which is not read: a
    /// mid grey's
    #[arg(long, default_value_t = 0.25)]
    reflectance: f32,
    /// Where the nose points in the model
    #[arg(long, value_parser = parse_vector, default_value = "0,0,-1", allow_hyphen_values = true)]
    forward: glam::Vec3,
    #[arg(long, value_parser = parse_vector, default_value = "0,1,0", allow_hyphen_values = true)]
    up: glam::Vec3,
    /// Metres to one unit of the model
    #[arg(long, default_value_t = 1.0)]
    meters_per_unit: f32,
    /// Measures the right side of every state. Without it, only of those whose sides are
    /// seen to differ
    #[arg(long)]
    both_sides: bool,
    /// Entries along the side of a square of directions: 33 are 2.8° apart
    #[arg(long, default_value_t = 33, value_parser = clap::value_parser!(u16).range(2..))]
    side: u16,
    /// Views to an entry, along each side of what it stands for
    #[arg(long, default_value_t = 1, value_parser = clap::value_parser!(u8).range(1..))]
    views: u8,
    /// The side of a cell of a view, in metres
    #[arg(long, default_value_t = 0.04)]
    cell: f32,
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
    let settings = Settings {
        side: arguments.side.into(),
        views_across: arguments.views.into(),
        cell_meters: arguments.cell,
        both_sides: arguments.both_sides,
    };

    check(&arguments)?;
    let output = arguments.output.clone().unwrap_or_else(|| arguments.model.with_extension("visual"));
    let states = match &arguments.states {
        Some(path) => read_states(path)?,
        None => vec![State { name: "clean".into(), ..State::default() }],
    };
    let airframe = airframe(arguments)?;
    let skins = airframe.skins(&states)?;
    let guessed: Vec<_> = airframe.guessed().collect();

    for (state, skin) in states.iter().zip(&skins) {
        println!("{}: {} triangles", state.name, skin.surfaces.len());
    }
    if !guessed.is_empty() {
        eprintln!(
            "warning: took {} for the paint of {guessed:?}, whose color is in a texture. Say better with --paint",
            airframe.reflectance
        );
    }
    let names: Vec<_> = states.iter().map(|state| state.name.as_str()).collect();
    let bytes = capture(&skins, &names, &settings);

    std::fs::write(&output, &bytes).map_err(|error| Error::new(format!("{}: {error}", output.display())))?;
    println!("{}: {} bytes in {:.1} s", output.display(), bytes.len(), started.elapsed().as_secs_f32());

    Ok(())
}

fn check(arguments: &Arguments) -> Result<(), Error> {
    if arguments.cell.is_nan() || arguments.cell <= 0.0 {
        return Err(Error::new("--cell has to be above 0"));
    }
    if !(0.0..=1.0).contains(&arguments.reflectance) {
        return Err(Error::new("--reflectance is from 0 to 1"));
    }

    Ok(())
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
        paints: arguments.paint,
        reflectance: arguments.reflectance,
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

fn parse_paint(text: &str) -> Result<Paint, String> {
    let parts = text.rsplit_once('=').and_then(|(pattern, part)| Some((pattern, part.parse::<f32>().ok()?)));

    match parts {
        Some((pattern, reflectance)) if (0.0..=1.0).contains(&reflectance) => {
            Ok(Paint { pattern: pattern.into(), reflectance })
        }
        _ => Err("pass a material and how much light it sends back from 0 to 1, as '*Grey*=0.3'".into()),
    }
}

fn parse_numbers<const COUNT: usize>(text: &str) -> Option<[f32; COUNT]> {
    let numbers: Option<Vec<f32>> = text.split(',').map(|number| number.trim().parse().ok()).collect();

    numbers?.try_into().ok()
}

fn parse_vector(text: &str) -> Result<glam::Vec3, String> {
    match parse_numbers(text) {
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
            "visual-capture jet.glb --output jet.visual --play ANIM_Gear_Retract=1 --paint *Grey*=0.3"
                .split(' '),
        );

        assert_eq!(arguments.play, [("ANIM_Gear_Retract".into(), 1.0)]);
        assert_eq!(arguments.paint, [Paint { pattern: "*Grey*".into(), reflectance: 0.3 }]);
    }
}
