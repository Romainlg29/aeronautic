use aeronautic_airframe::{Frame, Gpu, Model, Selection};
use aeronautic_shape::{Shape, fingerprint};
use aeronautic_shape_capture::{RESOLUTION, capture, engine_places};
use clap::Parser;
use glam::Vec3;
use std::error::Error;
use std::path::PathBuf;

/// Captures an aircraft model's shape on the GPU, for the effects that need it.
#[derive(Parser)]
#[command(version)]
struct Arguments {
    /// The model, a .glb. Or a captured .shape, to print what it holds
    model: PathBuf,

    /// Where to write the shape. By default beside the model, as .shape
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

    /// A node where an exhaust leaves. By default those whose extras have fx_kind exhaust
    #[arg(long, value_name = "NODE")]
    engine: Vec<String>,

    /// The airframe's origin in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,0,0", allow_hyphen_values = true)]
    origin: Vec3,

    /// Which way it flies in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,0,-1", allow_hyphen_values = true)]
    forward: Vec3,

    /// Which way is up in the model
    #[arg(long, value_name = "X,Y,Z", value_parser = vector, default_value = "0,1,0", allow_hyphen_values = true)]
    up: Vec3,

    /// Pixels along the longest side
    #[arg(long, default_value_t = RESOLUTION)]
    resolution: u32,
}

fn clip_fraction(text: &str) -> Result<(String, f32), String> {
    let (clip, fraction) = text.rsplit_once('=').ok_or("write it as CLIP=1")?;
    let fraction = fraction.parse().map_err(|_| format!("{fraction} is not a number from 0 to 1"))?;

    if (0.0..=1.0).contains(&fraction) {
        Ok((clip.to_owned(), fraction))
    } else {
        Err(format!("{fraction} is not from 0 to 1"))
    }
}

fn vector(text: &str) -> Result<Vec3, String> {
    let values: Vec<f32> = text
        .split(',')
        .map(|value| value.trim().parse().map_err(|_| format!("{value} is not a number")))
        .collect::<Result<_, _>>()?;

    <[f32; 3]>::try_from(values).map(Vec3::from).map_err(|_| "write it as three numbers: 0,0,-1".to_owned())
}

/// Nodes whose extras hold a value under a key.
fn nodes_with(model: &Model, key: &str, value: impl Into<serde_json::Value>) -> Vec<usize> {
    let value = value.into();

    (0..model.nodes.len()).filter(|node| model.nodes[*node].extras.get(key) == Some(&value)).collect()
}

fn find_engines(model: &Model, names: &[String]) -> Result<Vec<usize>, String> {
    if names.is_empty() {
        return Ok(nodes_with(model, "fx_kind", "exhaust"));
    }

    names
        .iter()
        .map(|name| model.find_node(name).ok_or_else(|| format!("the model has no node {name} for --engine")))
        .collect()
}

fn describe(shape: &Shape) {
    let dials = &shape.dials;

    println!(
        "wing    span {:.2} m, root chord {:.2} m, tip chord {:.2} m, sweep {:.1}°, from {:.2} m out",
        dials.span_meters,
        dials.root_chord_meters,
        dials.tip_chord_meters,
        dials.leading_edge_sweep_radians.to_degrees(),
        dials.root_span_meters,
    );
    println!(
        "body    length {:.2} m, largest section {:.2} m²",
        dials.fuselage_length_meters,
        shape.body.area_square_meters.iter().copied().fold(0.0, f32::max),
    );
    match &shape.secondary {
        Some(second) => println!(
            "second  {:?}, {:.2} m², tips {:.2} m out",
            second.kind, second.area_square_meters, second.semispan_meters
        ),
        None => println!("second  none"),
    }
    println!("engines {:.2?}", shape.engines);
    println!("measured to {:.1} mm", shape.cell_meters * 1000.0);
}

fn main() -> Result<(), Box<dyn Error>> {
    let arguments = Arguments::parse();
    let bytes = std::fs::read(&arguments.model)
        .map_err(|error| format!("cannot read {}: {error}", arguments.model.display()))?;

    if bytes.starts_with(&aeronautic_shape::MAGIC) {
        describe(&Shape::from_bytes(&bytes)?);

        return Ok(());
    }

    let model = Model::parse(&bytes)?;
    let mut pose = model.rest_pose();

    for (clip, fraction) in &arguments.play {
        pose.play(&model, clip, *fraction)?;
    }

    let hidden =
        if arguments.keep_hidden { Vec::new() } else { nodes_with(&model, "visible_default", false) };
    let selection = Selection::everything()
        .without_nodes(arguments.without)
        .without_materials(arguments.without_material);
    let names: Vec<_> = model
        .nodes
        .iter()
        .map(|node| node.name.as_str())
        .chain(model.materials.iter().map(|material| material.name.as_str()))
        .collect();

    for pattern in selection.unmatched(&names) {
        eprintln!("warning: nothing in the model is called {pattern}");
    }

    let selection = selection.without_nodes(hidden.iter().map(|node| model.nodes[*node].name.as_str()));
    let frame =
        Frame { origin: arguments.origin, forward: arguments.forward, up: arguments.up, ..Frame::default() };
    let engines = engine_places(&model, &pose, &frame, &find_engines(&model, &arguments.engine)?);
    let gpu = Gpu::open()?;
    let mesh = model.mesh(&pose, &selection, &frame);
    let started = std::time::Instant::now();
    let shape =
        Shape { source: fingerprint(&bytes), ..capture(&gpu, &mesh, &frame, engines, arguments.resolution)? };
    let seconds = started.elapsed().as_secs_f64();
    let output = arguments.output.unwrap_or_else(|| arguments.model.with_extension("shape"));
    let file = shape.to_bytes();

    std::fs::write(&output, &file).map_err(|error| format!("cannot write {}: {error}", output.display()))?;
    println!("{} triangles in {seconds:.2} s on {}", mesh.triangles.len(), gpu.name);
    describe(&shape);
    println!("{}: {} bytes", output.display(), file.len());

    Ok(())
}
