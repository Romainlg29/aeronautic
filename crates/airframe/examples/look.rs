//! Lists what a model has: `cargo run --example look -- jet.glb`.
use aeronautic_airframe::{Error, Frame, Gpu, Model, Selection};

fn main() -> Result<(), Error> {
    let path = std::env::args().nth(1).ok_or_else(|| Error::new("pass the path of a .glb"))?;
    let model = Model::open(path)?;
    let mesh = model.mesh(&model.rest_pose(), &Selection::everything(), &Frame::default());
    let (least, greatest) = mesh.bounds();

    println!("{} triangles, {:.2} m", mesh.triangles.len(), greatest - least);
    println!("clips: {:?}", model.clip_names().collect::<Vec<_>>());
    for node in &model.nodes {
        println!("{} {}", node.name, node.extras);
    }
    match Gpu::open() {
        Ok(gpu) => println!("GPU: {}", gpu.name),
        Err(error) => println!("{error}"),
    }

    Ok(())
}
