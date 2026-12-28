use crate::edges::{self, GpuEdge};
use crate::facets::{self, GpuTriangle, Surface};
use aeronautic_airframe::Bvh;
use glam::Vec3;

/// What stands in the radar's beam, made ready for the GPU.
pub struct Scatterer {
    pub least: Vec3,
    pub greatest: Vec3,
    pub bvh: Bvh,
    /// In the order of the tree's leaves
    pub triangles: Vec<GpuTriangle>,
    pub facets: Vec<GpuTriangle>,
    pub edges: Vec<GpuEdge>,
}

impl Scatterer {
    /// Cuts facets and edges to pieces no longer than this: about a wavelength.
    pub fn new(surfaces: impl IntoIterator<Item = Surface>, longest_meters: f32) -> Self {
        let surfaces = facets::without_doubles(surfaces);
        let corners: Vec<_> = surfaces.iter().map(|surface| surface.corners).collect();
        let bvh = Bvh::new(&corners);
        let triangles = bvh
            .order
            .iter()
            .map(|place| surfaces[*place as usize])
            .map(|surface| GpuTriangle::new(surface.corners, surface.reflection))
            .collect();

        Self {
            least: bvh.nodes[0].least,
            greatest: bvh.nodes[0].greatest,
            triangles,
            facets: facets::cut(&surfaces, longest_meters),
            edges: edges::find(&surfaces, &bvh, longest_meters),
            bvh,
        }
    }
}
