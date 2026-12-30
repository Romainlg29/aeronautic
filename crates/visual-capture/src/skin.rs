//! What an aircraft's skin sends back of the light that falls on it.
use aeronautic_airframe::{Bvh, is_even};
use aeronautic_visual_signature::{COEFFICIENTS, shapes};
use glam::{BVec3, DVec3, Vec3};
use std::f64::consts::TAU;
use std::sync::OnceLock;

/// Rays from a side of a triangle to the sky, and more from a large one.
const LEAST_RAYS: usize = 32;
const MOST_RAYS: usize = 1024;
const RAYS_PER_SQUARE_METER: f32 = 2_000.0;
/// How far off the skin a ray begins, so that it does not meet what it is leaving.
const OFF_METERS: f32 = 1e-3;

/// A piece of the skin.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Surface {
    pub corners: [Vec3; 3],
    /// How much of the light it sends back, 0 to 1
    pub reflectance: f32,
}

/// What a square metre sends to who looks at it: see `Shown::returned`.
pub type Returned = [f32; COEFFICIENTS];

/// An aircraft in one state.
pub struct Skin {
    pub surfaces: Vec<Surface>,
    normals: Vec<Vec3>,
    tree: Bvh,
    /// By surface: what its front and its back send. Worked out when first seen, as most of
    /// a detailed model never is
    returned: Vec<[OnceLock<Returned>; 2]>,
}

impl Skin {
    pub fn new(surfaces: Vec<Surface>) -> Self {
        let corners: Vec<_> = surfaces.iter().map(|surface| surface.corners).collect();
        let normals = corners.iter().map(|[a, b, c]| (b - a).cross(c - a).normalize_or_zero()).collect();
        let returned = surfaces.iter().map(|_| Default::default()).collect();

        Self { normals, tree: Bvh::new(&corners), returned, surfaces }
    }

    /// Whether it looks the same from the right as from the left.
    pub fn is_even(&self) -> bool {
        let (corners, reflectances): (Vec<_>, Vec<_>) =
            self.surfaces.iter().map(|surface| (surface.corners, surface.reflectance)).unzip();

        is_even(&corners, &reflectances)
    }

    /// Of the box around it.
    pub fn corners(&self) -> [Vec3; 8] {
        let (least, greatest) = (self.tree.nodes[0].least, self.tree.nodes[0].greatest);

        std::array::from_fn(|at| {
            Vec3::select(BVec3::new(at & 1 == 0, at & 2 == 0, at & 4 == 0), least, greatest)
        })
    }

    /// What a surface sends `toward` who sees it.
    pub fn returned(&self, surface: usize, toward: Vec3) -> &Returned {
        let is_back = self.normals[surface].dot(toward) < 0.0;

        self.returned[surface][usize::from(is_back)].get_or_init(|| self.gather(surface, is_back))
    }

    /// Asks which of the sky it sees, more often where that counts more. What it does not
    /// see is the aircraft itself, taken to be dark.
    fn gather(&self, surface: usize, is_back: bool) -> Returned {
        let Surface { corners: [a, b, c], reflectance } = self.surfaces[surface];
        let normal = if is_back { -self.normals[surface] } else { self.normals[surface] };
        let (right, up) = normal.any_orthonormal_pair();
        let square_meters = (b - a).cross(c - a).length() * 0.5;
        let rays = ((square_meters * RAYS_PER_SQUARE_METER) as usize).clamp(LEAST_RAYS, MOST_RAYS);
        let mut sum = [0.0; COEFFICIENTS];

        for ray in 0..rays {
            // Another place in the sequence for each surface
            let [u, v, turn, out] = scattered(surface * 97 + ray);
            // The half of the square past its diagonal is folded back into the triangle
            let (u, v) = if u + v > 1.0 { (1.0 - u, 1.0 - v) } else { (u, v) };
            let from = a + (b - a) * u as f32 + (c - a) * v as f32 + normal * OFF_METERS;
            let (across, along) = (TAU * turn).sin_cos();
            let leaning = out.sqrt() as f32;
            let toward = (right * along as f32 + up * across as f32) * leaning
                + normal * (1.0 - leaning * leaning).max(0.0).sqrt();

            if !self.tree.is_blocked(from, toward, |_| true) {
                let toward = DVec3::from(toward).normalize();

                for (sum, shape) in sum.iter_mut().zip(shapes(toward.to_array())) {
                    *sum += shape;
                }
            }
        }

        sum.map(|sum| (sum / rays as f64) as f32 * reflectance)
    }
}

/// Places from 0 to 1 that fill four dimensions evenly, however many there are (Roberts's
/// R4).
fn scattered(at: usize) -> [f64; 4] {
    [0.856_674_883_854_502_9, 0.733_891_856_627_126, 0.628_706_721_037_111_3, 0.538_597_257_224_617]
        .map(|step| (0.5 + at as f64 * step).fract())
}
