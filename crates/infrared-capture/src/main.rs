use aeronautic_airframe::{Attachment, Error, Frame, Model, State, read_states};
use aeronautic_infrared_capture::bands::CaptureBand;
use aeronautic_infrared_capture::capture::{Settings, capture};
use aeronautic_infrared_capture::plume::Exhaust;
use aeronautic_infrared_capture::states::{Airframe, Emitter};
use clap::Parser;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Instant;

/// Captures how brightly an aircraft shines in the infrared, from every side, from its 3D
/// model: its skin, its nozzles and its exhaust.
///
/// It needs no GPU, and takes seconds. The throttle, the speed and the altitude are asked
/// for when the file is read, so one capture serves them all.
///
/// Example: infrared-capture jet.glb --output jet.infrared --play ANIM_Gear_Retract=1
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb
    model: PathBuf,
    /// The .infrared file to write [default: the model's name]
    #[arg(short, long)]
    output: Option<PathBuf>,
    /// A band: SWIR, MWIR, LWIR, or a name and micrometres, as flare:1.8-2.6. May be
    /// repeated [default: those three]
    #[arg(long = "band")]
    bands: Vec<CaptureBand>,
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
    /// How well a material shines over a blackbody, 0 to 1, as '*Chrome*=0.1'. May be repeated
    #[arg(long, value_parser = parse_emitter)]
    emissivity: Vec<Emitter>,
    /// How well the rest shines: paint's
    #[arg(long, default_value_t = 0.9)]
    skin_emissivity: f32,
    /// A node where an exhaust leaves [default: those whose extras have fx_kind exhaust].
    /// May be repeated
    #[arg(long)]
    engine: Vec<String>,
    /// How wide each nozzle is from its middle on dry thrust, in metres. It opens for reheat
    /// by itself [default: measured]
    #[arg(long)]
    nozzle_radius: Option<f32>,
    /// The exhaust as it leaves on full dry thrust: kelvin and its Mach number
    #[arg(long, value_parser = parse_exhaust, default_value = "750,1")]
    dry: Exhaust,
    /// The exhaust as it leaves at full reheat: kelvin and its Mach number
    #[arg(long, value_parser = parse_exhaust, default_value = "1500,1.45")]
    reheat: Exhaust,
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
    #[arg(long, default_value_t = 2, value_parser = clap::value_parser!(u8).range(1..))]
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
        bands: if arguments.bands.is_empty() { CaptureBand::all() } else { arguments.bands.clone() },
        side: arguments.side.into(),
        views_across: arguments.views.into(),
        cell_meters: arguments.cell,
        both_sides: arguments.both_sides,
    };

    check(&arguments)?;
    let output = arguments.output.clone().unwrap_or_else(|| arguments.model.with_extension("infrared"));
    let states = match &arguments.states {
        Some(path) => read_states(path)?,
        None => vec![State { name: "clean".into(), ..State::default() }],
    };
    let scenes = airframe(arguments)?.scenes(&states, &settings.bands)?;

    for (state, scene) in states.iter().zip(&scenes) {
        let radii: Vec<_> = scene.nozzles.iter().map(|nozzle| nozzle.radius_meters).collect();

        println!("{}: {} triangles, nozzles of {radii:.2?} m", state.name, scene.surfaces.len());
        if radii.is_empty() {
            eprintln!("warning: it has no engine. Name the nodes where exhausts leave with --engine");
        }
    }
    let names: Vec<_> = states.iter().map(|state| state.name.as_str()).collect();
    let bytes = capture(&scenes, &names, &settings);

    std::fs::write(&output, &bytes).map_err(|error| Error::new(format!("{}: {error}", output.display())))?;
    println!("{}: {} bytes in {:.1} s", output.display(), bytes.len(), started.elapsed().as_secs_f32());

    Ok(())
}

fn check(arguments: &Arguments) -> Result<(), Error> {
    if !(arguments.cell > 0.0 && arguments.nozzle_radius.is_none_or(|radius| radius > 0.0)) {
        return Err(Error::new("--cell and --nozzle-radius have to be above 0"));
    }
    if !(0.0..=1.0).contains(&arguments.skin_emissivity) {
        return Err(Error::new("--skin-emissivity is from 0 to 1"));
    }

    Ok(())
}

fn airframe(arguments: Arguments) -> Result<Airframe, Error> {
    Ok(Airframe {
        model: Model::open(&arguments.model)?,
        common: State {
            name: String::new(),
            play: BTreeMap::from_iter(arguments.play),
            without: arguments.without,
            attach: arguments.attach,
        },
        without_materials: arguments.without_material,
        emitters: arguments.emissivity,
        emissivity: arguments.skin_emissivity,
        keeps_hidden: arguments.keep_hidden,
        frame: Frame {
            forward: arguments.forward,
            up: arguments.up,
            meters_per_unit: arguments.meters_per_unit,
            ..Frame::default()
        },
        engines: arguments.engine,
        nozzle_radius_meters: arguments.nozzle_radius,
        exhausts: [arguments.dry, arguments.reheat],
    })
}

fn parse_play(text: &str) -> Result<(String, f32), String> {
    let (clip, part) = text.split_once('=').unwrap_or((text, "1"));

    match part.parse() {
        Ok(part) if (0.0..=1.0).contains(&part) => Ok((clip.into(), part)),
        _ => Err("pass a clip and a part of it from 0 to 1, as ANIM_Gear_Retract=1".into()),
    }
}

fn parse_emitter(text: &str) -> Result<Emitter, String> {
    let parts = text.rsplit_once('=').and_then(|(pattern, part)| Some((pattern, part.parse::<f32>().ok()?)));

    match parts {
        Some((pattern, emissivity)) if (0.0..=1.0).contains(&emissivity) => {
            Ok(Emitter { pattern: pattern.into(), emissivity })
        }
        _ => Err("pass a material and how well it shines from 0 to 1, as '*Chrome*=0.1'".into()),
    }
}

fn parse_numbers<const COUNT: usize>(text: &str) -> Option<[f32; COUNT]> {
    let numbers: Option<Vec<f32>> = text.split(',').map(|number| number.trim().parse().ok()).collect();

    numbers?.try_into().ok()
}

fn parse_exhaust(text: &str) -> Result<Exhaust, String> {
    match parse_numbers(text) {
        Some([kelvin, mach]) if kelvin > 300.0 && kelvin <= 4_096.0 && mach > 0.0 => {
            Ok(Exhaust { kelvin, mach })
        }
        _ => Err("pass kelvin, from 300 to 4096, and a Mach number, as 1500,1.45".into()),
    }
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
            "infrared-capture jet.glb --output jet.infrared --band MWIR --play ANIM_Gear_Retract=1 --emissivity *Chrome*=0.1 --reheat 1700,1.45"
                .split(' '),
        );

        assert_eq!(arguments.bands.len(), 1);
        assert_eq!(arguments.reheat, Exhaust { kelvin: 1_700.0, mach: 1.45 });
        assert_eq!(arguments.emissivity[0].emissivity, 0.1);
    }
}
