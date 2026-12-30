//! The nearest and the furthest surface of a model, seen down its three axes.

mod draw;
mod gap;

use crate::Error;
use draw::Drawing;
pub use gap::Gap;

/// A triangle's corners in the canonical frame, metres.
pub type Triangle = [[f32; 3]; 3];

/// One axis's pair of views.
#[derive(Clone, Debug)]
pub struct DepthView {
    /// The axis it looks down: 0 x, 1 y, 2 z
    pub axis: usize,
    /// The two axes across it
    pub across: [usize; 2],
    pub width: usize,
    pub height: usize,
    /// Where the corner of pixel (0, 0) is on the two axes across
    pub origin: [f64; 2],
    pub cell_meters: f64,
    /// The least and the greatest coordinate along the axis, row after row. NaN where
    /// there is nothing
    pub near: Vec<f32>,
    pub far: Vec<f32>,
    /// On the view from above, the air between two things one over the other
    pub gap: Option<Gap>,
}

/// The six views, and the box they were taken in.
#[derive(Clone, Debug)]
pub struct AirframeViews {
    pub front: DepthView,
    pub top: DepthView,
    pub side: DepthView,
    pub min: [f64; 3],
    pub max: [f64; 3],
}

/// The box round every triangle.
#[derive(Clone, Copy, Debug)]
struct Bounds {
    min: [f64; 3],
    max: [f64; 3],
}

impl Bounds {
    fn round(triangles: &[Triangle]) -> Option<Self> {
        let mut bounds = Self { min: [f64::INFINITY; 3], max: [f64::NEG_INFINITY; 3] };

        for corner in triangles.iter().flatten() {
            for (axis, value) in corner.iter().enumerate() {
                bounds.min[axis] = bounds.min[axis].min(f64::from(*value));
                bounds.max[axis] = bounds.max[axis].max(f64::from(*value));
            }
        }

        let is_finite = bounds.min.iter().chain(&bounds.max).all(|value| value.is_finite());

        is_finite.then_some(bounds)
    }

    fn size(&self, axis: usize) -> f64 {
        self.max[axis] - self.min[axis]
    }

    fn longest(&self) -> f64 {
        (0..3).map(|axis| self.size(axis)).fold(1e-6, f64::max)
    }
}

/// Takes the six views, `resolution` pixels along the longest side of the model.
pub fn depth_views(
    device: &wgpu::Device,
    queue: &wgpu::Queue,
    triangles: &[Triangle],
    resolution: u32,
) -> Result<AirframeViews, Error> {
    let bounds = Bounds::round(triangles).ok_or(Error::NothingToCapture)?;
    // Two more than the resolution are drawn, so an edge on the box is not lost
    let most = device.limits().max_texture_dimension_2d.saturating_sub(2);

    if !(2..=most).contains(&resolution) {
        return Err(Error::Resolution { resolution, most });
    }

    let cell_meters = bounds.longest() / f64::from(resolution);
    let drawing = Drawing::new(device, queue, triangles)?;
    let view = |axis, across| drawing.view(&bounds, axis, across, cell_meters);

    let mut views = AirframeViews {
        front: view(0, [1, 2])?,
        top: view(1, [0, 2])?,
        side: view(2, [0, 1])?,
        min: bounds.min,
        max: bounds.max,
    };

    views.top.gap = gap::find(&views, triangles);

    Ok(views)
}
