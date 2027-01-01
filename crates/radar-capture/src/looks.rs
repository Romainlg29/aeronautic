//! Which directions and frequencies stand for one entry of the file.
use crate::bands::CaptureBand;
use aeronautic_radar_cross_section::direction;
use glam::{Vec3, Vec4};

/// A small generator of random numbers, the same for each capture (PCG's output step).
pub struct Random(u32);

impl Random {
    pub fn new(seed: u32) -> Self {
        Self(seed.wrapping_mul(747_796_405).wrapping_add(2_891_336_453))
    }

    pub fn whole(&mut self) -> u32 {
        self.0 = self.0.wrapping_mul(747_796_405).wrapping_add(2_891_336_453);
        let word = ((self.0 >> ((self.0 >> 28) + 4)) ^ self.0).wrapping_mul(277_803_737);

        (word >> 22) ^ word
    }

    /// From 0 to 1.
    pub fn part(&mut self) -> f32 {
        (self.whole() >> 8) as f32 / (1 << 24) as f32
    }
}

/// One tracing of rays, and the many directions and frequencies read from it.
pub struct View {
    /// From the aircraft to the radar
    pub toward: Vec3,
    /// Of each band in turn: a direction near `toward`, and a wave number
    pub looks: Vec<Vec4>,
    /// How many bands the looks are of, as many looks each
    pub bands: usize,
    pub seed: u32,
}

/// How the entries of the file are measured.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Sampling {
    /// Entries along a square's side
    pub side: usize,
    /// Tracings to an entry, along each side of what it stands for
    pub views_across: usize,
    /// Directions to a tracing, along each side of its part
    pub looks_across: usize,
}

impl Sampling {
    pub fn views_per_entry(&self) -> usize {
        self.views_across * self.views_across
    }

    pub fn looks_per_band(&self) -> usize {
        self.looks_across * self.looks_across
    }

    /// The views of one entry. An entry stands for the square halfway to its neighbours.
    /// Each view has a part of it, and each look a part of that, at a random place, with
    /// a random part of the band.
    pub fn views(
        &self,
        entry: usize,
        is_right: bool,
        bands: &[CaptureBand],
        random: &mut Random,
    ) -> Vec<View> {
        let step = 2.0 / (self.side - 1) as f32;
        let middle = [entry % self.side, entry / self.side].map(|at| at as f32 * step - 1.0);
        let turn = |[u, v]: [f32; 2]| {
            let place = [middle[0] + (u - 0.5) * step, middle[1] + (v - 0.5) * step];
            let toward = Vec3::from(direction(place));

            if is_right { toward * Vec3::new(1.0, 1.0, -1.0) } else { toward }
        };
        let view_size = 1.0 / self.views_across as f32;
        let look_size = view_size / self.looks_across as f32;

        (0..self.views_per_entry())
            .map(|view| {
                let corner =
                    [view % self.views_across, view / self.views_across].map(|at| at as f32 * view_size);
                let looks = bands.iter().flat_map(|band| {
                    shuffled(self.looks_per_band(), random)
                        .into_iter()
                        .enumerate()
                        .map(|(look, part)| {
                            let at = [look % self.looks_across, look / self.looks_across];
                            let place =
                                [0, 1].map(|way| corner[way] + (at[way] as f32 + random.part()) * look_size);
                            let part = (part as f32 + random.part()) / self.looks_per_band() as f32;

                            turn(place).extend(band.wave_number(part))
                        })
                        .collect::<Vec<_>>()
                });
                let looks = looks.collect();

                View {
                    toward: turn(corner.map(|corner| corner + view_size * 0.5)),
                    looks,
                    bands: bands.len(),
                    seed: random.whole(),
                }
            })
            .collect()
    }
}

/// The numbers below `count` in a random order.
fn shuffled(count: usize, random: &mut Random) -> Vec<usize> {
    let mut numbers: Vec<_> = (0..count).collect();

    for at in (1..count).rev() {
        numbers.swap(at, random.whole() as usize % (at + 1));
    }

    numbers
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn looks_all_over_the_band_and_near_the_view() {
        let sampling = Sampling { side: 33, views_across: 2, looks_across: 8 };
        let bands = ["X".parse().unwrap(), "S".parse().unwrap()];

        // The nose, on the rim, and somewhere in between
        for entry in [0, 33 * 16 + 9] {
            let views = sampling.views(entry, false, &bands, &mut Random::new(7));

            assert_eq!(views.len(), 4);
            for view in views {
                assert_eq!(view.looks.len(), 128);
                assert!((view.toward.length() - 1.0).abs() < 1e-5);
                assert!(view.looks.iter().all(|look| look.truncate().angle_between(view.toward) < 0.05));
                let mean = view.looks[..64].iter().map(|look| look.w).sum::<f32>() / 64.0;

                assert!((mean - 209.6).abs() < 1.0, "{mean}");
            }
        }
    }

    #[test]
    fn mirrors_the_right_side() {
        let sampling = Sampling { side: 9, views_across: 1, looks_across: 1 };
        let bands = ["X".parse().unwrap()];
        let [left, right] =
            [false, true].map(|is_right| sampling.views(30, is_right, &bands, &mut Random::new(1)).remove(0));

        assert_eq!(left.toward * Vec3::new(1.0, 1.0, -1.0), right.toward);
    }
}
