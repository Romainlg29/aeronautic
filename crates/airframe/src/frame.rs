use glam::{Mat4, Vec3};

/// Which way a model faces. The canonical frame is that of `canonicalFrame` in
/// `@aeronautic/core`: x aft, y up, and z = x × y, which is along the left wing.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Frame {
    pub origin: Vec3,
    /// Where the nose points in the model, by default -z
    pub forward: Vec3,
    pub up: Vec3,
    /// Metres to one unit of the model
    pub meters_per_unit: f32,
}

impl Default for Frame {
    fn default() -> Self {
        Self { origin: Vec3::ZERO, forward: Vec3::NEG_Z, up: Vec3::Y, meters_per_unit: 1.0 }
    }
}

impl Frame {
    /// The matrix from the model's own frame to the canonical one, in metres.
    pub fn to_canonical(&self) -> Mat4 {
        let aft = -self.forward.normalize_or(Vec3::NEG_Z);
        let up = (self.up - aft * self.up.dot(aft)).normalize_or(aft.any_orthonormal_vector());
        let span = aft.cross(up);
        let turn =
            Mat4::from_cols(aft.extend(0.0), up.extend(0.0), span.extend(0.0), self.origin.extend(1.0));

        Mat4::from_scale(Vec3::splat(self.meters_per_unit)) * turn.inverse()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn puts_the_tail_on_x_and_the_left_wing_on_z() {
        let turn = Frame::default().to_canonical();

        assert!(turn.transform_point3(Vec3::Z).abs_diff_eq(Vec3::X, 1e-6));
        assert!(turn.transform_point3(Vec3::Y).abs_diff_eq(Vec3::Y, 1e-6));
        assert!(turn.transform_point3(Vec3::NEG_X).abs_diff_eq(Vec3::Z, 1e-6));
    }

    #[test]
    fn scales_after_it_moves_the_origin() {
        let frame = Frame { origin: Vec3::new(0.0, 0.0, 10.0), meters_per_unit: 0.5, ..Frame::default() };
        let place = frame.to_canonical().transform_point3(Vec3::new(0.0, 0.0, 14.0));

        assert!(place.abs_diff_eq(Vec3::new(2.0, 0.0, 0.0), 1e-6), "{place}");
    }
}
