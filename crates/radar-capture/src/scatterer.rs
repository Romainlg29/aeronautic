use crate::edges::{self, GpuEdge};
use crate::facets::{self, GpuNormals, GpuTriangle, Surface};
use crate::layers::{self, Entry, Skin};
use aeronautic_airframe::Bvh;
use glam::Vec3;

/// What stands in the radar's beam, made ready for the GPU.
pub struct Scatterer {
    pub least: Vec3,
    pub greatest: Vec3,
    pub bvh: Bvh,
    /// In the order of the tree's leaves
    pub triangles: Vec<GpuTriangle>,
    /// Of the same triangles
    pub normals: Vec<GpuNormals>,
    pub facets: Vec<GpuTriangle>,
    pub edges: Vec<GpuEdge>,
    /// What the skins do to a wave. Empty when all is metal
    pub responses: Vec<Entry>,
}

impl Scatterer {
    /// Cuts facets and edges to pieces no longer than this: about a wavelength.
    pub fn new(surfaces: impl IntoIterator<Item = Surface>, longest_meters: f32) -> Self {
        let surfaces = facets::without_doubles(surfaces);
        let corners: Vec<_> = surfaces.iter().map(|surface| surface.corners).collect();
        let bvh = Bvh::new(&corners);
        let triangles = bvh.order.iter().map(|place| GpuTriangle::new(surfaces[*place as usize])).collect();
        let normals = facets::normals(&surfaces, edges::LEAST_TURN_RADIANS);
        let normals = bvh.order.iter().map(|place| normals[*place as usize]).collect();

        Self {
            least: bvh.nodes[0].least,
            greatest: bvh.nodes[0].greatest,
            triangles,
            normals,
            facets: facets::cut(&surfaces, longest_meters),
            edges: edges::find(&surfaces, &bvh, longest_meters),
            bvh,
            responses: Vec::new(),
        }
    }

    /// Gives the surfaces the skins that they name, for wave numbers from one to another.
    pub fn with_skins(mut self, skins: &[Skin], [least, greatest]: [f32; 2]) -> Self {
        let (least, greatest) = (f64::from(least), f64::from(greatest));
        let shares: Vec<_> = skins.iter().map(|skin| skin.share_through((least + greatest) * 0.5)).collect();

        if skins.is_empty() {
            return self;
        }
        for triangle in &mut self.triangles {
            if let Some(skin) = triangle.skin.checked_sub(1) {
                triangle.through = shares[skin as usize];
            }
        }
        self.responses = layers::table(skins, least, greatest);

        self
    }
}
