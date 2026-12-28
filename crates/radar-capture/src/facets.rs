//! The surface, cut small enough for one ray to say whether a facet is seen.
use bytemuck::{Pod, Zeroable};
use glam::Vec3;
use std::collections::HashSet;

/// Corners closer than this are one.
pub const WELD_METERS: f32 = 1e-4;

/// As `Triangle` in `common.wgsl`.
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
#[repr(C)]
pub struct GpuTriangle {
    pub a: Vec3,
    pub reflection: f32,
    pub ab: Vec3,
    pub spare: f32,
    pub ac: Vec3,
    pub spare2: f32,
}

impl GpuTriangle {
    pub fn new([a, b, c]: [Vec3; 3], reflection: f32) -> Self {
        Self { a, reflection, ab: b - a, spare: 0.0, ac: c - a, spare2: 0.0 }
    }
}

/// A surface that sends waves back.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Surface {
    pub corners: [Vec3; 3],
    /// How much of a wave's amplitude it sends back, 1 for bare metal
    pub reflection: f32,
}

pub fn weld(point: Vec3) -> [i32; 3] {
    (point / WELD_METERS).round().as_ivec3().to_array()
}

/// Leaves out slivers, and all but one of triangles in the same place, which would send
/// the same wave back twice.
pub fn without_doubles(surfaces: impl IntoIterator<Item = Surface>) -> Vec<Surface> {
    let mut known = HashSet::new();

    surfaces
        .into_iter()
        .filter(|surface| {
            let mut corners = surface.corners.map(weld);

            corners.sort_unstable();
            corners[0] != corners[1] && corners[1] != corners[2] && known.insert(corners)
        })
        .collect()
}

/// Halves each triangle across its longest side until none is longer than this.
pub fn cut(surfaces: &[Surface], longest_meters: f32) -> Vec<GpuTriangle> {
    let mut facets = Vec::with_capacity(surfaces.len());
    let mut ahead = Vec::new();

    for surface in surfaces {
        ahead.push(surface.corners);
        while let Some([a, b, c]) = ahead.pop() {
            let sides = [(b - c).length_squared(), (c - a).length_squared(), (a - b).length_squared()];
            let longest = Vec3::from(sides).max_position();

            if sides[longest] <= longest_meters * longest_meters {
                facets.push(GpuTriangle::new([a, b, c], surface.reflection));
                continue;
            }
            // The corner across the longest side first
            let [a, b, c] = [[a, b, c], [b, c, a], [c, a, b]][longest];
            let middle = (b + c) * 0.5;

            ahead.extend([[a, b, middle], [a, middle, c]]);
        }
    }

    facets
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cuts_without_losing_any_surface() {
        let surface = Surface { corners: [Vec3::ZERO, Vec3::X, Vec3::Y * 3.0], reflection: 0.5 };
        let facets = cut(&[surface], 0.1);
        let area: f32 = facets.iter().map(|facet| facet.ab.cross(facet.ac).length() * 0.5).sum();

        assert!((area - 1.5).abs() < 1e-4, "{area}");
        assert!(facets.iter().all(|facet| facet.ab.length() <= 0.1 && facet.ac.length() <= 0.1));
        assert!(facets.iter().all(|facet| facet.reflection == 0.5));
    }

    #[test]
    fn keeps_one_of_two_in_the_same_place() {
        let corners = [Vec3::ZERO, Vec3::X, Vec3::Y];
        let turned = [Vec3::X, Vec3::Y, Vec3::splat(1e-6)];
        let surfaces = [corners, turned].map(|corners| Surface { corners, reflection: 1.0 });

        assert_eq!(without_doubles(surfaces).len(), 1);
    }
}
