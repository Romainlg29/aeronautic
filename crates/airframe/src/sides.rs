//! Whether an aircraft's right side is as its left, so that one of them stands for both.
use crate::{Bvh, Hit};
use glam::Vec3;
use std::thread;

/// Of a view: finer than the thinnest missile, on anything as large as a fighter.
const CELL_METERS: f32 = 0.04;
/// Across a view of something smaller, whose cells are finer.
const CELLS: f32 = 500.0;
/// How far apart the sides may be, in cells: those of the docs' fighter differ by a centimetre.
const APART_CELLS: f32 = 0.5;
/// How far apart what the sides absorb or shine may be.
const STRENGTH_APART: f32 = 0.05;
/// Cells of one view that may differ: 0.064 m², a third of a thin missile's side. The docs'
/// fighter has 3, and 27 where its sensors' windows are told from its absorbing paint.
const STRAY_CELLS: usize = 40;
/// From the side, above, below, behind, ahead, and between them.
const VIEWS: [Vec3; 9] = [
    Vec3::Z,
    Vec3::Y,
    Vec3::NEG_Y,
    Vec3::X,
    Vec3::NEG_X,
    Vec3::new(1.0, 1.0, 1.0),
    Vec3::new(1.0, -1.0, 1.0),
    Vec3::new(-1.0, 1.0, 1.0),
    Vec3::new(-1.0, -1.0, 1.0),
];

/// Whether an aircraft looks the same from its right as from its left, in the canonical
/// frame. Each of the triangles has a strength: how well it sends waves back, or shines,
/// from 0 to 1.
pub fn is_even(triangles: &[[Vec3; 3]], strengths: &[f32]) -> bool {
    let skin = &Skin { triangles, strengths, tree: Bvh::new(triangles) };

    thread::scope(|scope| {
        let views = VIEWS.map(|toward| scope.spawn(move || is_even_from(skin, toward.normalize())));

        views.into_iter().all(|view| view.join().expect("a view of both sides"))
    })
}

/// What was measured on the left, once more for the right: by square, one after the other.
pub fn on_both_sides<T: Clone>(left: &[T], square: usize) -> Vec<T> {
    left.chunks(square).flat_map(|left| [left, left]).flatten().cloned().collect()
}

fn mirror(at: Vec3) -> Vec3 {
    at.with_z(-at.z)
}

struct Skin<'a> {
    triangles: &'a [[Vec3; 3]],
    strengths: &'a [f32],
    tree: Bvh,
}

impl Skin<'_> {
    /// Whether a ray meets something else than its mirror image does, wherever that is
    /// moved by one of `shifts`.
    fn differs(&self, from: Vec3, along: Vec3, shifts: &[Vec3], apart_meters: f32) -> bool {
        let left = self.tree.trace(from, along, f32::INFINITY);

        shifts.iter().all(|shift| {
            let right = self.tree.trace(mirror(from + *shift), mirror(along), f32::INFINITY);

            match (left, right) {
                (Some(left), Some(right)) => !self.is_like(left, right, along, apart_meters),
                (left, right) => left != right,
            }
        })
    }

    fn is_like(&self, left: Hit, right: Hit, along: Vec3, apart_meters: f32) -> bool {
        let [a, b, c] = self.triangles[left.triangle as usize];
        // Square to the surface, as a grazing ray goes far for a small step
        let facing = (b - a).cross(c - a).normalize_or_zero().dot(along).abs();
        let [one, other] = [left, right].map(|hit| self.strengths[hit.triangle as usize]);

        (left.distance - right.distance).abs() * facing <= apart_meters
            && (one - other).abs() <= STRENGTH_APART
    }
}

/// Sends rays in from a view and from its mirror image, and compares what they meet.
fn is_even_from(skin: &Skin, toward: Vec3) -> bool {
    let (least, greatest) = (skin.tree.nodes[0].least, skin.tree.nodes[0].greatest);
    let middle = ((least + greatest) * 0.5).with_z(0.0);
    let radius = (greatest - middle).abs().max((least - middle).abs()).length();
    let cell = CELL_METERS.min(2.0 * radius / CELLS);
    let across = (2.0 * radius / cell).ceil() as usize;
    // Turned, so that no straight edge lies along a row
    let (right, up) = toward.any_orthonormal_pair();
    let (right, up) = (right * 0.8 + up * 0.6, up * 0.8 - right * 0.6);
    let place = |at: usize| (at as f32 + 0.5) * cell - radius;
    let apart = APART_CELLS * cell;
    let shifts = [Vec3::ZERO, right * apart, right * -apart, up * apart, up * -apart];

    (0..across * across)
        .map(|ray| middle + toward * 2.0 * radius + right * place(ray % across) + up * place(ray / across))
        // From above, each ray already has its mirror image in the same view
        .filter(|from| toward.z > 0.0 || from.z > 0.0)
        .filter(|from| skin.differs(*from, -toward, &shifts, apart))
        .nth(STRAY_CELLS)
        .is_none()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A box from one corner to the other.
    fn block(least: Vec3, greatest: Vec3) -> Vec<[Vec3; 3]> {
        let corner = |at: usize| {
            Vec3::new(
                if at & 1 == 0 { least.x } else { greatest.x },
                if at & 2 == 0 { least.y } else { greatest.y },
                if at & 4 == 0 { least.z } else { greatest.z },
            )
        };

        [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]
            .into_iter()
            .flat_map(|[a, b, c, d]| [[a, b, c], [a, c, d]])
            .map(|corners| corners.map(corner))
            .collect()
    }

    /// A body and wings, and what hangs under the left one, moved so far from the middle.
    fn aircraft(shift: f32, stores: &[(f32, f32)]) -> Vec<[Vec3; 3]> {
        let mut parts = block(Vec3::new(-8.0, -0.7, -0.8), Vec3::new(8.0, 0.7, 0.8));

        parts.extend(block(Vec3::new(-1.0, -0.1, -6.0), Vec3::new(3.0, 0.1, 6.0 + shift)));
        for (out, half) in stores {
            let middle = Vec3::new(0.0, -0.5, *out);
            let half = Vec3::new(1.5, *half, *half);

            parts.extend(block(middle - half, middle + half));
        }

        parts
    }

    fn is_even_metal(triangles: &[[Vec3; 3]]) -> bool {
        is_even(triangles, &vec![1.0; triangles.len()])
    }

    #[test]
    fn finds_a_missile_under_one_wing_only() {
        assert!(is_even_metal(&aircraft(0.0, &[])));
        assert!(is_even_metal(&aircraft(0.0, &[(3.0, 0.064), (-3.0, 0.064)])));
        assert!(!is_even_metal(&aircraft(0.0, &[(3.0, 0.064)])));
        assert!(!is_even_metal(&aircraft(0.0, &[(-3.0, 0.064)])));
        // Two, but not across from each other
        assert!(!is_even_metal(&aircraft(0.0, &[(3.0, 0.064), (-4.0, 0.064)])));
    }

    #[test]
    fn forgives_what_a_modeller_does_not_see() {
        assert!(is_even_metal(&aircraft(0.01, &[])));
    }

    #[test]
    fn finds_a_side_that_absorbs_more() {
        let triangles = aircraft(0.0, &[(3.0, 0.2), (-3.0, 0.2)]);
        let mut strengths = vec![1.0; triangles.len()];

        strengths[24..36].fill(0.3);
        assert!(!is_even(&triangles, &strengths));
        strengths[36..48].fill(0.3);
        assert!(is_even(&triangles, &strengths));
    }

    #[test]
    fn looks_closer_at_a_small_drone() {
        let small = |stores: &[(f32, f32)]| {
            aircraft(0.0, stores).into_iter().map(|part| part.map(|at| at * 0.1)).collect::<Vec<_>>()
        };

        assert!(is_even_metal(&small(&[])));
        assert!(!is_even_metal(&small(&[(3.0, 0.1)])));
    }

    #[test]
    fn gives_each_square_twice() {
        assert_eq!(on_both_sides(&[1, 2, 3, 4], 2), [1, 2, 1, 2, 3, 4, 3, 4]);
    }
}
