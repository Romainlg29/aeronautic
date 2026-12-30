//! What the eye makes of it. The twin of `visualDetectionRangeMeters` and
//! `visualSearchRate` in `@aeronautic/signatures`, operation for operation.
//! `docs/design/visual-signature.md` has where the numbers are from.

/// An aircraft is never as bright all over as what is behind it: its shadows and glass
/// show. What is left of its contrast when it matches on the whole.
const LEAST_CONTRAST: f64 = 0.02;

/// Of the contrast 5 % is left at the visibility, by its definition: -ln 0.05.
const EXTINCTION: f64 = 2.996;

/// A lamp alone has no outline, and no eye tells this from one, m².
const LEAST_OUTLINE: f64 = 1e-3;

/// Darker than this the sky no longer matters to the eye, cd/m².
const DARKEST_NITS: f64 = 1e-5;

/// How near the last two steps toward a range are, as a share of it.
const CLOSE_ENOUGH: f64 = 1e-4;
const MOST_STEPS: usize = 24;

/// Whoever looks.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Eye {
    /// The meteorological visibility between them, in metres
    pub visibility_meters: f64,
    /// How much more contrast it needs than an observer in a laboratory
    pub field_factor: f64,
    /// How well it searches, per second and steradian: 17,000 for a pilot who expects
    /// nothing, 140,000 for one who was told where to look
    pub search_per_steradian_second: f64,
}

impl Default for Eye {
    /// A pilot who expects nothing, on a clear day.
    fn default() -> Self {
        Self { visibility_meters: 50_000.0, field_factor: 2.0, search_per_steradian_second: 17_000.0 }
    }
}

/// How an aircraft looks from one side, before the air between has taken its part.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Look {
    /// Its outline
    pub square_meters: f64,
    /// How much more light it sends than what it hides. Below 0 it is the darker one. Its
    /// lamps' candelas can be added to it
    pub candelas: f64,
    /// How bright what is behind it is, cd/m²
    pub background_nits: f64,
}

impl Look {
    /// How much brighter it is than what is behind it, over that: -1 is black.
    pub fn contrast(&self) -> f64 {
        self.candelas / (self.outline() * self.background_nits.max(DARKEST_NITS))
    }

    fn outline(&self) -> f64 {
        self.square_meters.max(LEAST_OUTLINE)
    }

    fn visible_contrast(&self) -> f64 {
        self.contrast().abs().max(LEAST_CONTRAST)
    }

    /// Whether an eye that looks straight at it sees it from here. Cheaper than its range.
    pub fn is_seen_from(&self, eye: &Eye, meters: f64) -> bool {
        self.needs(eye).margin(meters).0 > 0.0 && meters <= self.farthest_meters(eye)
    }

    /// How far away an eye that looks straight at it still sees it.
    pub fn detection_range_meters(&self, eye: &Eye) -> f64 {
        let needs = self.needs(eye);
        let Needs { contrast, large, linear, square, .. } = needs;
        let spare = contrast - large;

        if spare <= 0.0 {
            return 0.0;
        }
        // Where it would be lost without air between
        let clear = 2.0 * spare / (linear + (linear * linear + 4.0 * square * spare).sqrt());
        let mut least = 0.0;
        let mut greatest = clear.min(self.farthest_meters(eye));
        let mut meters = greatest;

        // Newton's steps, or half of what is left where one leaves it
        for _ in 0..MOST_STEPS {
            let (margin, slope) = needs.margin(meters);

            if margin > 0.0 {
                least = meters;
            } else {
                greatest = meters;
            }
            let next = meters - margin / slope;
            let next = if next > least && next < greatest { next } else { (least + greatest) * 0.5 };
            let step = (next - meters).abs();

            meters = next;
            if step <= meters * CLOSE_ENOUGH {
                break;
            }
        }

        meters
    }

    /// The visibility is how far away a large black thing is seen, by its definition, so what
    /// has no more contrast than that is not seen from farther.
    fn farthest_meters(&self, eye: &Eye) -> f64 {
        eye.visibility_meters * self.contrast().abs().max(1.0)
    }

    fn needs(&self, eye: &Eye) -> Needs {
        let Threshold { small, large, bend } = Threshold::at(self.background_nits.max(DARKEST_NITS));
        let square = small / self.outline();

        Needs {
            contrast: self.visible_contrast() / eye.field_factor,
            large,
            linear: bend * (square * large).sqrt(),
            square,
            visibility_meters: eye.visibility_meters,
        }
    }

    /// How often an eye that scans the sky would find it from here, per second. Over some
    /// time it finds it with a chance of `1 - exp(-rate × seconds)`.
    pub fn search_rate(&self, eye: &Eye, meters: f64) -> f64 {
        let steradians = self.outline() / (meters * meters);
        let contrast = self.visible_contrast().min(1.0);

        eye.search_per_steradian_second * steradians * contrast * transmitted(meters / eye.visibility_meters)
    }
}

/// What contrast there is, and what an eye needs at a distance r: large + linear r + square r².
#[derive(Clone, Copy)]
struct Needs {
    contrast: f64,
    large: f64,
    linear: f64,
    square: f64,
    visibility_meters: f64,
}

impl Needs {
    /// How much more contrast than needed is left from here, and how fast that changes.
    fn margin(&self, meters: f64) -> (f64, f64) {
        let left = self.contrast * transmitted(meters / self.visibility_meters);

        (
            left - (self.large + (self.linear + self.square * meters) * meters),
            -(left * EXTINCTION / self.visibility_meters + self.linear + 2.0 * self.square * meters),
        )
    }
}

/// What is left of a contrast at some share of the visibility: e^(-2.996 share), to one
/// part in a million. A machine's own exponential differs in its last bits.
fn transmitted(share: f64) -> f64 {
    let part = EXTINCTION * share / 256.0;
    let mut power = 1.0 + part * (1.0 + part * (1.0 / 2.0 + part * (1.0 / 6.0 + part * (1.0 / 24.0))));

    for _ in 0..8 {
        power *= power;
    }

    1.0 / power
}

/// The least contrast an observer sees in a laboratory, by Crumey's fit to Blackwell's
/// measurements.
struct Threshold {
    /// Of something small, times its steradians
    small: f64,
    /// Of something large
    large: f64,
    /// How much more between the two
    bend: f64,
}

impl Threshold {
    fn at(background_nits: f64) -> Self {
        let dark = 1.0 / background_nits.sqrt().sqrt();
        let root = (6.505e-4 * dark - 8.461e-4).max(1.772e-4 * dark + 7.167e-5);

        Self {
            small: root * root,
            large: (7.633e-3 * dark - 7.174e-3).max(2.72e-3),
            bend: (1.8 * (dark - 0.85)).clamp(0.2, 1.17),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dims_as_the_exponential_does() {
        for share in [0.0f64, 0.01, 0.5, 1.0, 3.0] {
            assert!((transmitted(share) / (-EXTINCTION * share).exp() - 1.0).abs() < 1e-6, "{share}");
        }
        // Farther than a number goes, there is nothing left
        assert_eq!(transmitted(1e9), 0.0);
    }

    /// Crumey's own way to join the two, whose powers differ between machines.
    #[test]
    fn follows_crumeys_threshold() {
        for (nits, bend) in
            [(1e-3f64, 0.6f64), (0.1, 0.6), (1.0, 0.8861), (100.0, 0.969), (3_400.0, 0.833), (8_000.0, 0.801)]
        {
            let Threshold { small, large, bend: more } = Threshold::at(nits);

            for arcminutes in [0.5f64, 2.0, 7.0, 20.0, 60.0] {
                let radius = arcminutes / 3_437.75 / 2.0;
                let few = small / (std::f64::consts::PI * radius * radius);
                let truth = (few.powf(bend) + large.powf(bend)).powf(1.0 / bend);
                let found = few + large + more * (few * large).sqrt();

                assert!((found / truth - 1.0).abs() < 0.08, "{nits} {arcminutes}: {found}, not {truth}");
            }
        }
    }
}
