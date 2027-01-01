//! Where an exhaust leaves, and how wide its nozzle is.
use aeronautic_airframe::{Bvh, Error};
use glam::Vec3;
use std::f32::consts::TAU;

/// How far ahead of the exhaust's node its walls are felt for, in metres.
const DEPTHS_METERS: [f32; 5] = [0.02, 0.05, 0.1, 0.15, 0.2];
const RAYS: usize = 64;
/// No engine's nozzle is wider than this from its middle.
const WIDEST_METERS: f32 = 3.0;

/// A nozzle, which opens aft.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Nozzle {
    /// The middle of its exit, in the canonical frame
    pub place: Vec3,
    /// Of the circle as large as its exit
    pub radius_meters: f32,
}

impl Nozzle {
    /// Feels for the walls about the middle of an exit.
    pub fn measure(place: Vec3, walls: &Bvh) -> Result<Self, Error> {
        let mut radii: Vec<f32> =
            DEPTHS_METERS.iter().filter_map(|depth| radius_at(place - Vec3::X * *depth, walls)).collect();

        radii.sort_by(f32::total_cmp);
        let radius_meters = *radii.get(radii.len() / 2).ok_or_else(|| {
            Error::new(format!(
                "found no nozzle around the exhaust at {place}. Say how wide it is with --nozzle-radius"
            ))
        })?;

        Ok(Self { place, radius_meters })
    }

    /// Whether another is its mirror image, or itself in the middle, within a tenth of its radius.
    pub fn is_across_from(&self, other: &Self) -> bool {
        let mirrored = other.place.with_z(-other.place.z);
        let apart = self.place.distance(mirrored).max((self.radius_meters - other.radius_meters).abs());

        apart <= 0.1 * self.radius_meters
    }
}

/// The circle as large as a slice across the pipe, if there are walls most of the way round.
fn radius_at(middle: Vec3, walls: &Bvh) -> Option<f32> {
    let hits: Vec<f32> = (0..RAYS)
        .filter_map(|ray| {
            let (up, side) = (TAU * ray as f32 / RAYS as f32).sin_cos();

            walls.trace(middle, Vec3::new(0.0, up, side), WIDEST_METERS).map(|hit| hit.distance)
        })
        .collect();
    let squares: f32 = hits.iter().map(|distance| distance * distance).sum();

    (hits.len() * 4 >= RAYS * 3).then(|| (squares / hits.len() as f32).sqrt())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn feels_how_wide_a_pipe_is() {
        let at = |x: f32, turn: usize| {
            let (up, side) = (TAU * turn as f32 / 48.0).sin_cos();

            Vec3::new(x, up * 0.45, side * 0.45)
        };
        let pipe: Vec<[Vec3; 3]> = (0..48)
            .flat_map(|turn| {
                [
                    [at(4.0, turn), at(5.0, turn), at(5.0, turn + 1)],
                    [at(4.0, turn), at(5.0, turn + 1), at(4.0, turn + 1)],
                ]
            })
            .collect();
        let walls = Bvh::new(&pipe);
        let nozzle = Nozzle::measure(Vec3::X * 5.0, &walls).unwrap();

        assert!((nozzle.radius_meters - 0.45).abs() < 0.002, "{nozzle:?}");
        assert!(Nozzle::measure(Vec3::X * 9.0, &walls).unwrap_err().to_string().contains("--nozzle-radius"));
    }
}
