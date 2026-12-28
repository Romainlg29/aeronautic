//! Captures an aircraft model's shape: six depth views on the GPU, then what the
//! effects need, measured from them once instead of on every page.
//!
//! The reasons and the measurements are in `docs/design/shape-capture.md`.

mod error;
pub mod measure;
pub mod views;

use aeronautic_airframe::{Frame, Gpu, Mesh, Model, Pose};
use aeronautic_shape::Shape;
pub use error::Error;
use measure::measure_airframe;
use views::{Triangle, depth_views};

/// Pixels along the longest side of the aircraft: 9 mm on a fighter. Four times as many
/// moves its edges by a few millimetres more.
pub const RESOLUTION: u32 = 2048;

/// Where the exhausts of these nodes are, in the canonical frame.
pub fn engine_places(model: &Model, pose: &Pose, frame: &Frame, nodes: &[usize]) -> Vec<[f32; 3]> {
    let places = model.node_matrices(pose);
    let to_canonical = frame.to_canonical();

    nodes
        .iter()
        .map(|node| to_canonical.transform_point3(places[*node].w_axis.truncate()).to_array())
        .collect()
}

/// Captures a posed model, whose mesh was taken in the same frame.
pub fn capture(
    gpu: &Gpu,
    mesh: &Mesh,
    frame: &Frame,
    engines: Vec<[f32; 3]>,
    resolution: u32,
) -> Result<Shape, Error> {
    let triangles: Vec<Triangle> =
        mesh.triangles.iter().map(|triangle| triangle.corners.map(|corner| corner.to_array())).collect();
    let views = depth_views(&gpu.device, &gpu.queue, &triangles, resolution)?;
    let measured = measure_airframe(&views)?;

    Ok(Shape {
        frame: aeronautic_shape::Frame {
            position: frame.origin.to_array(),
            forward: frame.forward.to_array(),
            up: frame.up.to_array(),
        },
        min: views.min.map(|value| value as f32),
        max: views.max.map(|value| value as f32),
        cell_meters: views.top.cell_meters as f32,
        source: 0,
        dials: measured.dials,
        wing: measured.wing,
        secondary: measured.secondary,
        body: measured.body,
        engines,
    })
}
