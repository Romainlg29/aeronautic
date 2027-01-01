use aeronautic_airframe::{Attachment, Error, Frame, Gpu, Model, State, read_states};
use aeronautic_radar_capture::bands::CaptureBand;
use aeronautic_radar_capture::capture::{Settings, capture};
use aeronautic_radar_capture::finished::Finished;
use aeronautic_radar_capture::layers::{Skin, read_skins};
use aeronautic_radar_capture::looks::Sampling;
use aeronautic_radar_capture::states::{Absorber, Airframe};
use clap::Parser;
use std::collections::BTreeMap;
use std::io::{IsTerminal, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::{Duration, Instant};

/// Captures how large an aircraft looks to a radar, from every side, from its 3D model.
///
/// Each state is kept in a folder next to the output, as jet.rcs.finished, until all are
/// done. After a failure, run the same command again to go on from there.
///
/// Example: radar-capture jet.glb --output jet.rcs --band X --play ANIM_Gear_Retract=1
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb
    model: PathBuf,
    /// The .rcs file to write [default: the model's name]
    #[arg(short, long)]
    output: Option<PathBuf>,
    /// A radar band: L, S, C, X, Ku, K, Ka, or a name and gigahertz, as search:2.9-3.1.
    /// May be repeated
    #[arg(long = "band", default_value = "X")]
    bands: Vec<CaptureBand>,
    /// Plays a clip to a part of its length, as ANIM_Gear_Retract=1. May be repeated
    #[arg(long, value_parser = parse_play)]
    play: Vec<(String, f32)>,
    /// Leaves out nodes and what is below them, as 'CKPT_*'. May be repeated
    #[arg(long)]
    without: Vec<String>,
    /// Leaves out a material: what a radar sees through, as a radome. May be repeated
    #[arg(long)]
    without_material: Vec<String>,
    /// Keeps parts whose extras say visible_default: false or on_ground: true
    #[arg(long)]
    keep_hidden: bool,
    /// Hangs a part of another model from a node, as HP_L=stores.glb#STORE_Pylon. Where
    /// several nodes share a name, put one above it first, as HP_L/HP_Pylon. May be repeated
    #[arg(long)]
    attach: Vec<Attachment>,
    /// Decibels that a material swallows of what it is struck by, as '*RAM*=10'. Without
    /// it everything is bare metal. May be repeated
    #[arg(long, value_parser = parse_absorber)]
    absorb: Vec<Absorber>,
    /// A material that is a pane of glass or plastic, seen through, and its millimetres
    /// [default: 10], as 'Canopy_*=12'. Without it glass is metal. May be repeated
    #[arg(long, value_parser = parse_glass)]
    glass: Vec<Skin>,
    /// A JSON list of what materials are made of, layer by layer: what they send back then
    /// follows from the angle, the frequency and the polarization. crates/README.md says how
    #[arg(long)]
    skins: Option<PathBuf>,
    /// A JSON list of states to capture into the one file, each with a name and, on top
    /// of the options here, its own play, without and attach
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
    /// Measures the right side of every state. Without it, only of those whose sides are
    /// seen to differ
    #[arg(long)]
    both_sides: bool,
    /// Entries along the side of a square of directions: 65 are 1.4° apart
    #[arg(long, default_value_t = 65, value_parser = clap::value_parser!(u16).range(2..))]
    side: u16,
    /// Views traced for an entry, along each side of what it stands for
    #[arg(long, default_value_t = 2, value_parser = clap::value_parser!(u8).range(1..))]
    views: u8,
    /// Directions and frequencies read from a view, along each side of its part
    #[arg(long, default_value_t = 8, value_parser = clap::value_parser!(u8).range(1..=16))]
    looks: u8,
    /// The side of a tube of rays, in wavelengths
    #[arg(long, default_value_t = 0.4)]
    ray_waves: f32,
    /// The longest side of a facet, in wavelengths
    #[arg(long, default_value_t = 4.0)]
    facet_waves: f32,
    /// How often a ray is thrown back before it is given up
    #[arg(long, default_value_t = 16)]
    bounces: u32,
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
    let settings = Settings {
        bands: arguments.bands.clone(),
        sampling: Sampling {
            side: arguments.side.into(),
            views_across: arguments.views.into(),
            looks_across: arguments.looks.into(),
        },
        ray_waves: arguments.ray_waves,
        facet_waves: arguments.facet_waves,
        bounces: arguments.bounces,
        both_sides: arguments.both_sides,
    };

    if !(settings.ray_waves > 0.0 && settings.facet_waves > 0.0) {
        return Err(Error::new("--ray-waves and --facet-waves have to be above 0"));
    }
    let output = arguments.output.clone().unwrap_or_else(|| arguments.model.with_extension("rcs"));

    check_output(&output)?;
    let states = match &arguments.states {
        Some(path) => read_states(path)?,
        None => vec![State { name: "clean".into(), ..State::default() }],
    };
    let airframe = airframe(arguments)?;
    let gpu = Gpu::open()?;

    eprintln!("on {}", gpu.name);
    if gpu.is_software {
        eprintln!(
            "this is no real GPU: expect a hundred times the time, or pass a smaller --side and --views 1"
        );
    }
    let finished = finished(&output)?;
    let mut progress = Progress::default();
    let bytes = capture(&gpu, &airframe, &states, &settings, Some(&finished), |state, done, all| {
        progress.show(&states[state].name, done, all);
    })?;

    std::fs::write(&output, &bytes).map_err(|error| Error::new(format!("{}: {error}", output.display())))?;
    println!("{}: {} bytes", output.display(), bytes.len());
    if let Err(error) = finished.remove() {
        eprintln!("the finished states are of no more use, but could not be removed: {error}");
    }

    Ok(())
}

/// Hours of measuring are lost when they cannot be written.
fn check_output(output: &Path) -> Result<(), Error> {
    let folder = output.parent().filter(|folder| !folder.as_os_str().is_empty()).unwrap_or(Path::new("."));

    if !folder.is_dir() {
        return Err(Error::new(format!(
            "there is no folder {} to write to. Make it first",
            folder.display()
        )));
    }
    if output.is_dir() {
        return Err(Error::new(format!("{} is a folder. Name a file to write", output.display())));
    }

    Ok(())
}

/// Beside the output. A program built anew may measure differently, so it starts over.
fn finished(output: &Path) -> Result<Finished, Error> {
    let tool = std::env::current_exe()
        .and_then(std::fs::read)
        .map_err(|error| Error::new(format!("cannot read this program: {error}")))?;
    let mut folder = output.as_os_str().to_owned();

    folder.push(".finished");

    Ok(Finished::new(folder, &tool))
}

fn airframe(arguments: Arguments) -> Result<Airframe, Error> {
    let mut skins = arguments.glass;

    if let Some(path) = &arguments.skins {
        skins.extend(read_skins(path)?);
    }

    Ok(Airframe {
        model: Model::open(&arguments.model)?,
        common: State {
            play: BTreeMap::from_iter(arguments.play),
            without: arguments.without,
            attach: arguments.attach,
            ..State::default()
        },
        without_materials: arguments.without_material,
        absorbers: arguments.absorb,
        skins,
        keeps_hidden: arguments.keep_hidden,
        frame: Frame {
            forward: arguments.forward,
            up: arguments.up,
            meters_per_unit: arguments.meters_per_unit,
            ..Frame::default()
        },
    })
}

/// Says how far a capture is, every few seconds.
#[derive(Default)]
struct Progress {
    began: Option<Instant>,
    said: Option<Instant>,
}

impl Progress {
    fn show(&mut self, state: &str, done: usize, all: usize) {
        let now = Instant::now();
        let is_live = std::io::stderr().is_terminal();
        let pause = Duration::from_secs(if is_live { 1 } else { 30 });
        let is_due = self.said.is_none_or(|said| now - said >= pause);

        if done == 1 {
            self.began = Some(now);
        } else if self.began.is_none() {
            eprintln!("{state}: kept from an earlier run");
            return;
        }
        if !is_due && done != all {
            return;
        }
        let part = (done - 1).max(1) as f32;
        let left = (now - self.began.unwrap_or(now)).as_secs_f32() / part * (all - done) as f32;
        let end = if is_live && done != all { "\r" } else { "\n" };

        self.said = Some(now);
        eprint!("{state}: {done} of {all} directions, {:.0} min left   {end}", (left / 60.0).ceil());
        // Nothing is lost when nobody reads it
        let _ = std::io::stderr().flush();
        if done == all {
            self.began = None;
        }
    }
}

fn parse_play(text: &str) -> Result<(String, f32), String> {
    let (clip, part) = text.split_once('=').unwrap_or((text, "1"));

    match part.parse() {
        Ok(part) if (0.0..=1.0).contains(&part) => Ok((clip.into(), part)),
        _ => Err("pass a clip and a part of it from 0 to 1, as ANIM_Gear_Retract=1".into()),
    }
}

fn parse_absorber(text: &str) -> Result<Absorber, String> {
    let parts = text.rsplit_once('=').and_then(|(pattern, part)| Some((pattern, part.parse::<f32>().ok()?)));

    match parts {
        Some((pattern, decibels)) if decibels >= 0.0 => Ok(Absorber { pattern: pattern.into(), decibels }),
        _ => Err("pass a material and the decibels it swallows, as '*RAM*=10'".into()),
    }
}

fn parse_glass(text: &str) -> Result<Skin, String> {
    let (material, millimeters) = text.rsplit_once('=').unwrap_or((text, "10"));

    match millimeters.parse() {
        Ok(millimeters) if millimeters > 0.0 => Ok(Skin::glass(material, millimeters)),
        _ => Err("pass a material and the glass's millimetres, as 'Canopy_*=12'".into()),
    }
}

fn parse_vector(text: &str) -> Result<glam::Vec3, String> {
    let numbers: Vec<f32> = text.split(',').filter_map(|number| number.trim().parse().ok()).collect();

    match numbers[..] {
        [x, y, z] if x != 0.0 || y != 0.0 || z != 0.0 => Ok(glam::Vec3::new(x, y, z)),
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
            "radar-capture jet.glb --output jet.rcs --band X --band S --play ANIM_Gear_Retract=1 --absorb *RAM*=10 --forward -1,0,0"
                .split(' '),
        );

        assert_eq!(arguments.bands.len(), 2);
        assert_eq!(arguments.play, [("ANIM_Gear_Retract".to_owned(), 1.0)]);
        assert_eq!(arguments.forward, glam::Vec3::NEG_X);
    }

    #[test]
    fn takes_glass_with_and_without_its_thickness() {
        assert_eq!(parse_glass("Canopy_*=12").unwrap(), Skin::glass("Canopy_*", 12.0));
        assert_eq!(parse_glass("Canopy_*").unwrap(), Skin::glass("Canopy_*", 10.0));
        assert!(parse_glass("Canopy_*=thick").is_err() && parse_glass("Canopy_*=-1").is_err());
    }
}
