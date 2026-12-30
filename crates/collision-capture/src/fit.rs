//! How closely the hulls lie on the skin.
use aeronautic_airframe::Bvh;
use aeronautic_collision_shape::Hull;
use aeronautic_flight_capture::{Triangle, at_once};
use glam::Vec3;

/// How far apart the hulls are looked at.
const SPACING_METERS: f32 = 0.1;

/// Where that is from: the skin is up to the hull's tolerance outside of it.
const OUT_METERS: f32 = 0.02;

/// How far under the outside of the hulls the skin is.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Fit {
    /// Over half of their area it is no further than this
    pub median_meters: f32,
    /// And over nine tenths of it
    pub most_meters: f32,
}

type Plane = (Vec3, f32);

fn planes(hull: &Hull) -> Vec<Plane> {
    hull.triangles
        .iter()
        .map(|triangle| {
            let [a, b, c] = triangle.map(|corner| Vec3::from(hull.vertices[usize::from(corner)]));
            let normal = (b - a).cross(c - a).normalize_or_zero();

            (normal, normal.dot(a))
        })
        .collect()
}

/// Looks from the outside of the hulls straight in, for the skin.
pub fn fit(hulls: &[Hull], skin: &[Triangle]) -> Fit {
    let tree = Bvh::new(&skin.iter().map(|triangle| triangle.map(|at| at.as_vec3())).collect::<Vec<_>>());
    let solids: Vec<Vec<Plane>> = hulls.iter().map(planes).collect();
    let is_in = |at: Vec3, own: usize| {
        solids.iter().enumerate().any(|(hull, planes)| {
            hull != own && planes.iter().all(|(normal, offset)| normal.dot(at) < *offset)
        })
    };
    let own: Vec<usize> = (0..hulls.len()).collect();
    let mut gaps: Vec<f32> = at_once(&own, |own| {
        let hull = &hulls[*own];
        let mut gaps = Vec::new();

        for (triangle, (normal, _)) in hull.triangles.iter().zip(&solids[*own]) {
            let [a, b, c] = triangle.map(|corner| Vec3::from(hull.vertices[usize::from(corner)]));
            let area = (b - a).cross(c - a).length() / 2.0;
            let count = (area / (SPACING_METERS * SPACING_METERS)).ceil() as usize;

            for step in 0..count {
                // Evenly over the triangle, by two numbers that never line up
                let (one, two) = ((step as f32 + 0.5) / count as f32, (step as f32 * 0.618_034).fract());
                let root = one.sqrt();
                let at = a * (1.0 - root) + b * (root * (1.0 - two)) + c * (root * two);

                // Just outside, as neighbours share the plane that they were cut at
                if !is_in(at + *normal * OUT_METERS, *own) {
                    let hit = tree.trace(at + *normal * OUT_METERS, -*normal, 100.0);

                    gaps.push(hit.map_or(100.0, |hit| (hit.distance - OUT_METERS).max(0.0)));
                }
            }
        }

        gaps
    })
    .concat();

    gaps.sort_unstable_by(f32::total_cmp);

    let at = |share: f32| gaps.get((gaps.len() as f32 * share) as usize).copied().unwrap_or_default();

    Fit { median_meters: at(0.5), most_meters: at(0.9) }
}
