//! How a stretch of wing is built: the angle that it stands at on the aircraft, and the
//! curve of its middle line. Both lift with the aircraft level.
use crate::linear::Factored;
use crate::planform::Section;

/// The middle line is a curve of this many terms, constant to cubic: enough for a droop
/// at one end and a reflex at the other, and too few to follow the steps of a model.
const TERMS: usize = 4;
/// Points further off the curve than this many times the usual are a pylon's or a probe's.
const STRAY: f64 = 3.0;
/// How often the curve is fitted again without them.
const REFITS: usize = 4;
/// How much of what a curve would lift in thin air it does: the skin's slowed air fills some
/// of it. Measured on NACA RM A50A10's wing.
const CURVED: f64 = 0.85;
/// Up to so many times as thick for its chord as the outer wing it is all wing, and from
/// there on less and less, until it is body.
const ALL_WING: f64 = 1.5;
const ALL_BODY: f64 = 2.5;

/// The middle line's height, over the chord, by the share of the chord from the leading
/// edge: the factors of each power of it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Camber([f64; TERMS]);

impl Camber {
    /// Through the heights of the middle at shares of the chord, both over the chord.
    pub fn through(points: &[(f64, f64)]) -> Self {
        let mut held = points.to_vec();
        let mut camber = Self::fit(&held);

        for _ in 0..REFITS {
            let off = |(along, height): &(f64, f64)| (camber.height(*along) - height).abs();
            let mut offs: Vec<f64> = held.iter().map(off).collect();

            offs.sort_by(f64::total_cmp);

            let most = STRAY * offs.get(offs.len() / 2).copied().unwrap_or(0.0) + 1e-6;

            held.retain(|point| off(point) <= most);
            camber = Self::fit(&held);
        }

        camber.felt()
    }

    /// As the air has it: the angle between its ends, and `CURVED` of the curve over that.
    fn felt(&self) -> Self {
        let chord = self.height(1.0) - self.height(0.0);
        let mut felt = self.times(CURVED);

        felt.0[1] += (1.0 - CURVED) * chord;

        felt
    }

    fn fit(points: &[(f64, f64)]) -> Self {
        let mut squares = vec![0.0; TERMS * TERMS];
        let mut sums = [0.0; TERMS];

        if points.len() < 2 * TERMS {
            return Self::default();
        }

        for (along, height) in points {
            for row in 0..TERMS {
                sums[row] += along.powi(row as i32) * height;

                for column in 0..TERMS {
                    squares[row * TERMS + column] += along.powi((row + column) as i32);
                }
            }
        }

        let solved = Factored::new(TERMS, squares).solve(&sums);

        Self(std::array::from_fn(|term| solved[term]))
    }

    fn height(&self, along: f64) -> f64 {
        self.0.iter().rev().fold(0.0, |sum, factor| sum * along + factor)
    }

    /// How steeply it goes down towards the tail at a share of the chord: the angle that a
    /// plate there would have to stand at, nose up, to do the same.
    pub fn angle(&self, along: f64) -> f64 {
        -(self.0[1] + along * (2.0 * self.0[2] + along * 3.0 * self.0[3]))
    }

    /// Part of the way from one to another.
    pub fn mix(&self, other: &Self, share: f64) -> Self {
        Self(std::array::from_fn(|term| self.0[term] + (other.0[term] - self.0[term]) * share))
    }

    pub fn times(&self, share: f64) -> Self {
        Self(self.0.map(|factor| factor * share))
    }
}

/// How much of a stretch is wing and not body, by its thickness over its chord and the
/// outer wing's.
fn wing_share(ratio: f64, thickness: f64) -> f64 {
    1.0 - crate::linear::smooth_step(ALL_WING * thickness, ALL_BODY * thickness, ratio)
}

/// Leaves out of each stretch's camber what is the body's shape. Out from the root nothing
/// is body, so what is as thick as one there has something hung on it, and takes the
/// camber of the wing on either side.
pub fn settle(sections: &mut [Section], root: usize, thickness: f64, is_wing: impl Fn(&Section) -> bool) {
    let before = sections.to_vec();
    let is_plain = |section: &Section| {
        section.strip >= root && is_wing(section) && wing_share(section.ratio(), thickness) >= 0.5
    };
    let plain: Vec<&Section> = before.iter().filter(|section| is_plain(section)).collect();

    for section in sections {
        let share = wing_share(section.ratio(), thickness);

        if section.strip < root || !is_wing(section) {
            // A tailplane beside the body keeps its own
            section.camber = section.camber.times(if is_wing(section) { 0.0 } else { share });
        } else if share < 0.5 {
            let inner = plain.iter().rfind(|other| other.strip < section.strip);
            let outer = plain.iter().find(|other| other.strip > section.strip);

            section.camber = match (inner, outer) {
                (Some(inner), Some(outer)) => {
                    let along = (section.strip - inner.strip) as f64 / (outer.strip - inner.strip) as f64;

                    inner.camber.mix(&outer.camber, along)
                }
                // Next to the body it is a fillet
                (None, Some(_)) | (None, None) => Camber::default(),
                (Some(inner), None) => inner.camber,
            };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A parabola of 2 % of the chord on a wing set at 3 degrees, with a pylon under it.
    #[test]
    fn finds_the_curve_and_the_angle_that_a_wing_is_built_with() {
        let angle = 3_f64.to_radians();
        let middle = |along: f64| 0.08 * along * (1.0 - along) - angle * along;
        let points: Vec<(f64, f64)> = (0..100)
            .map(|step| {
                let along = f64::from(step) / 99.0;
                let hung = if (0.4..0.55).contains(&along) { -0.05 } else { 0.0 };

                (along, middle(along) + hung)
            })
            .collect();
        let camber = Camber::through(&points);

        for along in [0.0, 0.3, 0.75, 1.0] {
            let wanted = angle - CURVED * 0.08 * (1.0 - 2.0 * along);

            assert!((camber.angle(along) - wanted).abs() < 2e-3, "{along}: {}", camber.angle(along));
        }
    }
}
