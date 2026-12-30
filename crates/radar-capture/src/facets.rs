//! The surface, cut small enough for one ray to say whether a facet is seen.
use bytemuck::{Pod, Zeroable};
use glam::{Vec3, Vec4};
use std::collections::{HashMap, HashSet};

/// Corners closer than this are one.
pub const WELD_METERS: f32 = 1e-4;

/// As `Triangle` in `common.wgsl`.
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
#[repr(C)]
pub struct GpuTriangle {
    pub a: Vec3,
    pub reflection: f32,
    pub ab: Vec3,
    pub skin: u32,
    pub ac: Vec3,
    pub through: f32,
}

impl GpuTriangle {
    pub fn new(surface: Surface) -> Self {
        let Surface { corners: [a, b, c], reflection, skin } = surface;

        Self { a, reflection, ab: b - a, skin, ac: c - a, through: 0.0 }
    }
}

/// A surface that sends waves back.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Surface {
    pub corners: [Vec3; 3],
    /// How much of a wave's amplitude it sends back, 1 for bare metal
    pub reflection: f32,
    /// Its place among the skins, from 1. 0 for none: metal, or what `reflection` says
    pub skin: u32,
}

impl Surface {
    pub fn metal(corners: [Vec3; 3]) -> Self {
        Self { corners, reflection: 1.0, skin: 0 }
    }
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

/// The skin's own direction at each corner of a triangle, where its facets stand for a curve.
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
#[repr(C)]
pub struct GpuNormals {
    /// The last number is spare
    pub corners: [Vec4; 3],
}

/// Averages the faces that meet at each corner, but for those across a sharp edge.
pub fn normals(surfaces: &[Surface], least_edge_radians: f32) -> Vec<GpuNormals> {
    let least_like = least_edge_radians.cos();
    let faces: Vec<Vec3> = surfaces
        .iter()
        .map(|Surface { corners: [a, b, c], .. }| (*b - *a).cross(*c - *a).normalize_or_zero())
        .collect();
    let mut meeting: HashMap<[i32; 3], Vec<(u32, f32)>> = HashMap::new();

    for (face, surface) in surfaces.iter().enumerate() {
        let [a, b, c] = surface.corners;

        for [at, one, other] in [[a, b, c], [b, c, a], [c, a, b]] {
            let angle = (one - at).angle_between(other - at);

            meeting.entry(weld(at)).or_default().push((face as u32, angle));
        }
    }

    surfaces
        .iter()
        .zip(&faces)
        .map(|(surface, face)| GpuNormals {
            corners: surface.corners.map(|corner| {
                let sum: Vec3 = meeting[&weld(corner)]
                    .iter()
                    .map(|(other, angle)| (faces[*other as usize], angle))
                    // Whichever way round the model has them
                    .map(|(other, angle)| (other * other.dot(*face).signum(), angle))
                    .filter(|(other, _)| other.dot(*face) >= least_like)
                    .map(|(other, angle)| other * *angle)
                    .sum();

                sum.normalize_or(*face).extend(0.0)
            }),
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
                facets.push(GpuTriangle::new(Surface { corners: [a, b, c], ..*surface }));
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
        let surface = Surface { reflection: 0.5, ..Surface::metal([Vec3::ZERO, Vec3::X, Vec3::Y * 3.0]) };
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
        let surfaces = [corners, turned].map(Surface::metal);

        assert_eq!(without_doubles(surfaces).len(), 1);
    }

    #[test]
    fn smooths_a_curve_and_not_a_sharp_edge_whichever_way_its_faces_turn() {
        let floor = [Vec3::ZERO, Vec3::Z, Vec3::X];
        let direction = |other: [Vec3; 3]| normals(&[floor, other].map(Surface::metal), 0.5)[0].corners[0];
        let gentle = Vec3::new(-1.0, -0.2, 0.0);
        let bent = direction([Vec3::ZERO, gentle, Vec3::Z]);

        assert!(bent.x < -0.05 && bent.y > 0.9, "{bent}");
        assert!(bent.abs_diff_eq(direction([Vec3::ZERO, Vec3::Z, gentle]), 1e-6));
        assert_eq!(direction([Vec3::ZERO, Vec3::NEG_Y, Vec3::Z]), Vec4::Y);
    }
}
