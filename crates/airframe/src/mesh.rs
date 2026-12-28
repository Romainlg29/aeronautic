use glam::Vec3;

/// One triangle in the canonical frame, in metres.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Triangle {
    pub corners: [Vec3; 3],
    /// Its place in `Model::nodes`
    pub node: u32,
    /// Its place in `Model::materials`
    pub material: u32,
}

/// What an aircraft looks like in one pose.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Mesh {
    pub triangles: Vec<Triangle>,
}

impl Mesh {
    /// The box around it: its least and its greatest corner.
    pub fn bounds(&self) -> (Vec3, Vec3) {
        self.triangles
            .iter()
            .flat_map(|triangle| triangle.corners)
            .fold((Vec3::INFINITY, Vec3::NEG_INFINITY), |(least, greatest), corner| {
                (least.min(corner), greatest.max(corner))
            })
    }
}
