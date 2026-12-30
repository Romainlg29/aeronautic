use aeronautic_airframe::{Attachment, Error, Model, Selection, State, read_states};
use aeronautic_hit_map::HitMap;
use aeronautic_hit_map_capture::capture::{Scene, capture};
use aeronautic_hit_map_capture::parts::{Parts, default_parts, read_parts};
use clap::Parser;
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::process::ExitCode;
use std::time::Instant;

/// Captures which part of an aircraft a round or a fragment reaches, from any place and in
/// any direction, from its 3D model, for a game to damage what was hit.
///
/// It needs no GPU, and takes about a second. Places are in the model's own frame.
///
/// Example: hit-map-capture jet.glb --parts jet-parts.json --play ANIM_Gear_Retract=1
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb
    model: PathBuf,
    /// The .hitmap file to write [default: the model's name]
    #[arg(short, long)]
    output: Option<PathBuf>,
    /// A JSON list of parts, each a name and its nodes, as
    /// [{ "name": "cockpit", "nodes": ["CKPT_*"] }] [default: the model's first nodes that
    /// are side by side]
    #[arg(long)]
    parts: Option<PathBuf>,
    /// Plays a clip to a part of its length, as ANIM_Gear_Retract=1. May be repeated
    #[arg(long, value_parser = parse_play)]
    play: Vec<(String, f32)>,
    /// Leaves out nodes and what is below them, as 'LIGHT_*'. May be repeated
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
    /// The side of a cell, in metres: about how far off a hit can be
    #[arg(long, default_value_t = 0.1)]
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

    if !(arguments.cell > 0.0 && arguments.cell.is_finite()) {
        return Err(Error::new("--cell has to be above 0"));
    }
    let output = arguments.output.clone().unwrap_or_else(|| arguments.model.with_extension("hitmap"));
    let scenes_and_parts = scenes(&arguments)?;
    let (scenes, parts) = &scenes_and_parts;
    let bytes = capture(scenes, parts, arguments.cell)?;

    describe(&bytes, scenes)?;
    std::fs::write(&output, &bytes).map_err(|error| Error::new(format!("{}: {error}", output.display())))?;
    println!("{}: {} bytes in {:.1} s", output.display(), bytes.len(), started.elapsed().as_secs_f32());

    Ok(())
}

fn scenes(arguments: &Arguments) -> Result<(Vec<Scene>, Parts), Error> {
    let model = Model::open(&arguments.model)?;
    let common = State {
        play: BTreeMap::from_iter(arguments.play.iter().cloned()),
        without: arguments.without.clone(),
        attach: arguments.attach.clone(),
        ..State::default()
    };
    let states = match &arguments.states {
        Some(path) => read_states(path)?,
        None => vec![State { name: "clean".into(), ..State::default() }],
    };
    let list = match &arguments.parts {
        Some(path) => read_parts(path)?,
        None => default_parts(&model),
    };
    let posed = states
        .iter()
        .map(|state| {
            model
                .in_states(&[&common, state])
                .map_err(|error| Error::new(format!("state {:?}: {error}", state.name)))
        })
        .collect::<Result<Vec<_>, _>>()?;
    let parts = Parts::new(list, &posed.iter().map(|(model, _)| model).collect::<Vec<_>>())?;
    let mut scenes = Vec::new();

    for (state, (model, pose)) in states.iter().zip(&posed) {
        let selection = Selection::everything()
            .without_nodes(common.without.iter().chain(&state.without))
            .without_materials(&arguments.without_material);
        let unmatched = selection.unmatched(model);

        if !unmatched.is_empty() {
            return Err(Error::new(format!("no part or material of the model fits {unmatched:?}")));
        }
        let selection = if arguments.keep_hidden { selection } else { selection.without_hidden(model) };

        scenes.push(Scene::new(&state.name, model, pose, &selection, &parts));
    }

    Ok((scenes, parts))
}

/// Prints how much of each part is seen from all round, and warns of what never is.
fn describe(bytes: &[u8], scenes: &[Scene]) -> Result<(), Error> {
    let map = HitMap::parse(bytes).map_err(|error| Error::new(error.to_string()))?;
    let corners = [-1.0, 1.0].map(|x| [-1.0, 1.0].map(|y| [-1.0, 1.0].map(|z| [x, y, z])));

    for (state, scene) in scenes.iter().enumerate() {
        let mut areas = vec![0.0; map.parts().len()];

        for toward in corners.as_flattened().as_flattened() {
            map.exposed_square_meters(state, *toward, 4_000, &mut areas);
        }
        println!(
            "{}: {} triangles. Seen from its eight corners, on average:",
            scene.name,
            scene.mesh.triangles.len()
        );
        for (part, area) in map.parts().zip(areas) {
            let note = if area == 0.0 { ", so only what goes through another part reaches it" } else { "" };

            println!("  {part}: {:.2} m²{note}", area / 8.0);
        }
    }

    Ok(())
}

fn parse_play(text: &str) -> Result<(String, f32), String> {
    let (clip, part) = text.split_once('=').unwrap_or((text, "1"));

    match part.parse() {
        Ok(part) if (0.0..=1.0).contains(&part) => Ok((clip.into(), part)),
        _ => Err("pass a clip and a part of it from 0 to 1, as ANIM_Gear_Retract=1".into()),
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
            "hit-map-capture jet.glb --parts jet-parts.json --play ANIM_Gear_Retract=1".split(' '),
        );

        assert_eq!(arguments.parts, Some("jet-parts.json".into()));
        assert_eq!(arguments.play, [("ANIM_Gear_Retract".into(), 1.0)]);
    }
}
