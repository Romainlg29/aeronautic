//! The sharp edges of a surface, where a wave is diffracted.
use crate::facets::{Surface, WELD_METERS, weld};
use aeronautic_airframe::Bvh;
use bytemuck::{Pod, Zeroable};
use glam::Vec3;
use std::collections::HashMap;
use std::f32::consts::PI;

/// Where faces turn by less, the facets of a curved surface meet.
pub const LEAST_TURN_RADIANS: f32 = 30.0 * PI / 180.0;
/// How far past an open edge to look for the surface going on.
const SEAM_METERS: f32 = 3e-3;

/// As `Edge` in `common.wgsl`.
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
#[repr(C)]
pub struct GpuEdge {
    pub middle: Vec3,
    pub reflection: f32,
    pub along: Vec3,
    /// The angle outside of the wedge, over π: 2 for the edge of a sheet
    pub outside: f32,
    pub into: Vec3,
    pub skin: u32,
    pub out: Vec3,
    pub other_skin: u32,
}

/// A face at an edge: which way it goes from there, and what it sends back.
#[derive(Clone, Copy)]
struct Face {
    into: Vec3,
    normal: Vec3,
    reflection: f32,
    skin: u32,
}

struct Shared {
    ends: [Vec3; 2],
    faces: Vec<Face>,
}

/// Finds the edges, cut to pieces no longer than this. An edge is between two faces, or
/// the end of one. It does not matter which way round the model has its triangles.
pub fn find(surfaces: &[Surface], bvh: &Bvh, longest_meters: f32) -> Vec<GpuEdge> {
    let mut found = Vec::new();

    for edge in shared_edges(surfaces) {
        let [first, second] = match edge.faces[..] {
            [face] if !goes_on(&edge, face, bvh) => [face, face],
            [first, second] => [first, second],
            // Where three faces meet, no wedge is told
            _ => continue,
        };
        let inside = first.into.angle_between(second.into);

        if inside > PI - LEAST_TURN_RADIANS {
            continue;
        }
        let across = second.into - first.into * first.into.dot(second.into);
        let out = if across.length() > 1e-3 { -across.normalize() } else { first.normal };
        let whole = edge.ends[1] - edge.ends[0];
        let pieces = (whole.length() / longest_meters).ceil().max(1.0);

        found.extend((0..pieces as u32).map(|piece| GpuEdge {
            middle: edge.ends[0] + whole * ((piece as f32 + 0.5) / pieces),
            reflection: (first.reflection + second.reflection) * 0.5,
            along: whole / pieces,
            outside: 2.0 - inside / PI,
            into: first.into,
            skin: first.skin,
            out,
            other_skin: second.skin,
        }));
    }

    found
}

/// In the order that the model has them, for a capture to come out the same each time.
fn shared_edges(surfaces: &[Surface]) -> Vec<Shared> {
    let mut places: HashMap<[[i32; 3]; 2], usize> = HashMap::new();
    let mut edges: Vec<Shared> = Vec::new();

    for surface in surfaces {
        let [a, b, c] = surface.corners;
        let normal = (b - a).cross(c - a).normalize_or_zero();

        for [from, to, across] in [[a, b, c], [b, c, a], [c, a, b]] {
            let along = (to - from).normalize_or_zero();
            let into = (across - from).reject_from_normalized(along).normalize_or_zero();
            let mut key = [weld(from), weld(to)];

            if normal == Vec3::ZERO || into == Vec3::ZERO || key[0] == key[1] {
                continue;
            }
            key.sort_unstable();
            let place = *places.entry(key).or_insert_with(|| {
                edges.push(Shared { ends: [from, to], faces: Vec::new() });
                edges.len() - 1
            });

            edges[place].faces.push(Face {
                into,
                normal,
                reflection: surface.reflection,
                skin: surface.skin,
            });
        }
    }

    edges
}

/// Whether another part takes up where a face ends, though they share no corners.
fn goes_on(edge: &Shared, face: Face, bvh: &Bvh) -> bool {
    let past = (edge.ends[0] + edge.ends[1]) * 0.5 - face.into * (SEAM_METERS * 0.5 + WELD_METERS);
    let start = past + face.normal * SEAM_METERS;

    bvh.trace(start, -face.normal, 2.0 * SEAM_METERS).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3) -> [Surface; 2] {
        [[a, b, c], [a, c, d]].map(Surface::metal)
    }

    fn edges_of(surfaces: &[Surface]) -> Vec<GpuEdge> {
        let triangles: Vec<_> = surfaces.iter().map(|surface| surface.corners).collect();

        find(surfaces, &Bvh::new(&triangles), 10.0)
    }

    #[test]
    fn finds_the_rim_of_a_sheet_and_not_its_diagonal() {
        let edges = edges_of(&quad(Vec3::ZERO, Vec3::X, Vec3::X + Vec3::Y, Vec3::Y));

        assert_eq!(edges.len(), 4);
        assert!(edges.iter().all(|edge| edge.outside == 2.0));
    }

    #[test]
    fn finds_a_corner_of_270_degrees_whichever_way_its_faces_turn() {
        let (a, b) = (Vec3::ZERO, Vec3::Z);
        let floor = quad(a, b, b + Vec3::X, a + Vec3::X);
        let mut wall = quad(a, b, b + Vec3::Y, a + Vec3::Y);

        for _ in 0..2 {
            let edges = edges_of(&[floor, wall].concat());
            let corner = edges.iter().find(|edge| (edge.outside - 1.5).abs() < 1e-4).unwrap();

            // Away from the other face
            assert!(corner.out.dot(corner.into) == 0.0 && (corner.out.x + corner.out.y + 1.0).abs() < 1e-5);
            wall = wall.map(|Surface { corners: [a, b, c], .. }| Surface::metal([a, c, b]));
        }
    }

    #[test]
    fn sees_a_seam_between_parts_that_share_no_corners() {
        let left = quad(Vec3::ZERO, Vec3::X, Vec3::X + Vec3::Y, Vec3::Y);
        let right = quad(
            Vec3::X - Vec3::Y,
            Vec3::X * 2.0 - Vec3::Y,
            Vec3::new(2.0, 2.0, 0.0),
            Vec3::new(1.0, 2.0, 0.0),
        );
        let edges = edges_of(&[left, right].concat());

        // Neither side of the shorter one's end counts
        assert!(!edges.iter().any(|edge| edge.middle.abs_diff_eq(Vec3::new(1.0, 0.5, 0.0), 1e-3)));
    }
}
