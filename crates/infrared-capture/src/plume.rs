//! An exhaust as a gas that shines: a core, and what it mixes with behind it.
use crate::bands::CaptureBand;
use crate::nozzle::Nozzle;
use crate::planck::radiance;
use glam::Vec3;
use std::f32::consts::LN_2;

/// The air it is let out into: about 5 km up, at an airliner's speed.
const AIR_KELVIN: f32 = 250.0;
const AIRSPEED_METERS_PER_SECOND: f32 = 250.0;
/// Of hot exhaust: γ and J/(kg K).
const GAMMA: f32 = 1.3;
const GAS_CONSTANT: f32 = 288.7;
/// How fast a round jet's half-width grows in still air, as `@aeronautic/afterburner` has it.
const SPREAD: f32 = 0.11;
/// Where it is no longer worth following, in core lengths and in half-widths.
const CORES: f32 = 4.0;
const HALF_WIDTHS: f32 = 2.2;

/// Where hot carbon dioxide and water shine, in micrometres, and how much of it a metre
/// of exhaust takes up in sea level's air. See docs/design/infrared-signature.md.
const LINES: [([f32; 2], f32); 2] = [([2.5, 2.9], 0.015), ([4.17, 4.55], 0.3)];

/// Along the plume and across it.
const TABLE: [usize; 2] = [256, 64];
/// Gas with less exhaust than this is within 25 K of the air, and shines nothing to speak of.
const FAINTEST_SHARE: f32 = 0.02;
const STEPS: u32 = 24;

/// How the gas leaves the nozzle.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Exhaust {
    pub kelvin: f32,
    pub mach: f32,
}

impl Exhaust {
    /// How much wider the nozzle opens for this than for `other`, over its radius. An
    /// engine passes as much air with its burner lit, so its throat grows as the root of
    /// the gas's total temperature, and its exit with the Mach number.
    pub fn widening_from(self, other: Self) -> f32 {
        let area = |exhaust: Self| {
            let stagnation = 1.0 + (GAMMA - 1.0) / 2.0 * exhaust.mach * exhaust.mach;
            let power = (GAMMA + 1.0) / (2.0 * (GAMMA - 1.0));
            let over_throat = (2.0 / (GAMMA + 1.0) * stagnation).powf(power) / exhaust.mach;

            (exhaust.kelvin * stagnation).sqrt() * over_throat
        };

        (area(self) / area(other)).sqrt()
    }
}

/// What a band sees of one of the gas's lines.
struct Line {
    band: usize,
    absorption_per_meter: f32,
    /// What a metre of it shines, over what a blackbody as hot as the exit does
    glow: Vec<f32>,
}

/// The plume behind nozzles of one size.
pub struct Plume {
    radius_meters: f32,
    core_meters: f32,
    spread: f32,
    length_meters: f32,
    /// Of the cylinder around it
    reach_meters: f32,
    /// How much of the gas is exhaust, by place along and across
    share: Vec<f32>,
    lines: Vec<Line>,
}

impl Plume {
    pub fn new(exhaust: Exhaust, radius_meters: f32, bands: &[CaptureBand]) -> Self {
        let speed = exhaust.mach * (GAMMA * GAS_CONSTANT * exhaust.kelvin).sqrt();
        let coflow = (AIRSPEED_METERS_PER_SECOND / speed).min(0.9);
        let shear = (1.0 - coflow) / (1.0 + coflow);
        let thin = (AIR_KELVIN / exhaust.kelvin).powf(0.28);
        // Lau's core
        let core_meters = 2.0 * radius_meters * (4.2 + 1.1 * exhaust.mach * exhaust.mach) * thin / shear;
        let spread = SPREAD * shear;
        let length_meters = CORES * core_meters;
        let mut plume = Self {
            radius_meters,
            core_meters,
            spread,
            length_meters,
            reach_meters: (HALF_WIDTHS * spread * length_meters).max(radius_meters),
            share: Vec::new(),
            lines: Vec::new(),
        };

        plume.share = (0..TABLE[0] * TABLE[1]).map(|at| plume.share_at(plume.middle_of(at))).collect();
        plume.lines = bands
            .iter()
            .enumerate()
            .flat_map(|(band, sees)| {
                let whole = radiance(sees.micrometers, exhaust.kelvin.into());
                let plume = &plume;

                LINES.iter().filter_map(move |(line, absorption)| {
                    let seen = [line[0].max(sees.micrometers[0]), line[1].min(sees.micrometers[1])];

                    (seen[0] < seen[1]).then(|| plume.line(band, seen, *absorption, exhaust.kelvin, whole))
                })
            })
            .collect();

        plume
    }

    fn line(&self, band: usize, seen: [f32; 2], absorption_per_meter: f32, kelvin: f32, whole: f64) -> Line {
        // Planck's law once for each temperature, and not for each place
        let hot: Vec<f32> = (0..=256)
            .map(|step| {
                let share = f64::from(step) / 256.0;
                let kelvin = f64::from(AIR_KELVIN) + share * f64::from(kelvin - AIR_KELVIN);

                (radiance(seen, kelvin) / whole) as f32
            })
            .collect();
        let glow =
            self.share.iter().map(|share| share * absorption_per_meter * hot[(share * 256.0) as usize]);

        Line { band, absorption_per_meter, glow: glow.collect() }
    }

    fn middle_of(&self, at: usize) -> [f32; 2] {
        [
            ((at / TABLE[1]) as f32 + 0.5) / TABLE[0] as f32 * self.length_meters,
            ((at % TABLE[1]) as f32 + 0.5) / TABLE[1] as f32 * self.reach_meters,
        ]
    }

    /// How much of the gas is exhaust, and so how much hotter than the air it is.
    fn share_at(&self, [along, across]: [f32; 2]) -> f32 {
        let core = self.radius_meters * (1.0 - along / self.core_meters).max(0.0);
        let half_width = (self.spread * along).max(1e-3);
        let out = (across - core).max(0.0) / half_width;

        (self.core_meters / along).min(1.0) * (-LN_2 * out * out).exp()
    }

    /// Where a sight line is in the cylinder around the plume, in metres `toward` the
    /// seeker from `from`: its far end and its near one.
    fn span(&self, from: Vec3, toward: Vec3) -> Option<[f32; 2]> {
        let slope = toward.y * toward.y + toward.z * toward.z;
        let middle = from.y * toward.y + from.z * toward.z;
        let beyond = from.y * from.y + from.z * from.z - self.reach_meters * self.reach_meters;
        let (mut far, mut near) = (f32::NEG_INFINITY, f32::INFINITY);

        if slope > 1e-9 {
            let root = (middle * middle - slope * beyond).max(0.0).sqrt();

            (far, near) = ((-middle - root) / slope, (-middle + root) / slope);
        } else if beyond > 0.0 {
            return None;
        }
        if toward.x.abs() > 1e-6 {
            let ends = [-from.x / toward.x, (self.length_meters - from.x) / toward.x];

            far = far.max(ends[0].min(ends[1]));
            near = near.min(ends[0].max(ends[1]));
        } else if !(0.0..=self.length_meters).contains(&from.x) {
            return None;
        }

        (near > far).then_some([far, near])
    }

    /// Adds, for each band, how much of a blackbody as hot as the exit a sight line sees.
    /// `behind` is how near the aircraft is on it, and `part` where in each step to look.
    pub fn look(&self, from: Vec3, toward: Vec3, behind: f32, part: f32, seen: &mut [f32]) {
        let Some([far, near]) = self.span(from, toward) else { return };
        let far = far.max(behind);

        if near <= far {
            return;
        }
        let step = (near - far) / STEPS as f32;
        let mut depths = [0.0f32; 2 * LINES.len()];
        let scale = [TABLE[0] as f32 / self.length_meters, TABLE[1] as f32 / self.reach_meters];

        for at in 0..STEPS {
            let place = from + toward * (near - (at as f32 + part) * step);
            let along = ((place.x * scale[0]) as usize).min(TABLE[0] - 1);
            let across = ((place.y.hypot(place.z) * scale[1]) as usize).min(TABLE[1] - 1);
            let cell = along * TABLE[1] + across;
            let share = self.share[cell];

            if share < FAINTEST_SHARE {
                continue;
            }
            for (line, depth) in self.lines.iter().zip(&mut depths) {
                let taken = line.absorption_per_meter * share * step;

                // What is nearer the seeker takes its part of it
                seen[line.band] += line.glow[cell] * step * (-*depth - 0.5 * taken).exp();
                *depth += taken;
            }
        }
    }

    /// The box around the plume of a nozzle: a corner of each end's square.
    pub fn corners(&self, nozzle: &Nozzle) -> [Vec3; 8] {
        std::array::from_fn(|corner| {
            let side = |bit: usize| if corner & bit == 0 { -self.reach_meters } else { self.reach_meters };
            let along = if corner & 1 == 0 { 0.0 } else { self.length_meters };

            nozzle.place + Vec3::new(along, side(2), side(4))
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const REHEAT: Exhaust = Exhaust { kelvin: 1_500.0, mach: 1.45 };

    fn plume() -> Plume {
        Plume::new(REHEAT, 0.45, &CaptureBand::all())
    }

    #[test]
    fn is_hot_in_its_core_and_cools_behind_it() {
        let plume = plume();

        assert_eq!(plume.share_at([1.0, 0.0]), 1.0);
        assert!((plume.share_at([plume.core_meters * 2.0, 0.0]) - 0.5).abs() < 1e-3);
        assert!(plume.share_at([1.0, 0.8]) < 0.01);
    }

    #[test]
    fn shines_as_its_lines_do_across_its_core() {
        let plume = plume();
        let mut seen = [0.0; 3];

        for part in 0..64 {
            let part = (part as f32 + 0.5) / 64.0;

            plume.look(Vec3::new(0.3, 0.0, 0.0), Vec3::Z, f32::NEG_INFINITY, part, &mut seen);
        }
        let [short, middle, long] = seen.map(|seen| seen / 64.0);
        // 0.9 m of it, by Beer and Lambert, in the part of the band that the line has
        let line = radiance([4.17, 4.55], 1_500.0) / radiance([3.0, 5.0], 1_500.0);
        let truth = line as f32 * (1.0 - (-0.3f32 * 0.9).exp());

        assert!((middle / truth - 1.0).abs() < 0.1, "{middle}, not {truth}");
        assert!(short < middle * 0.2, "{short}");
        assert_eq!(long, 0.0);
    }

    #[test]
    fn opens_the_nozzle_for_the_burner() {
        let dry = Exhaust { kelvin: 750.0, mach: 1.0 };

        // √(1973 / 863) of the throat, and 1.16 of it at the exit
        assert!((REHEAT.widening_from(dry) - 1.32).abs() < 0.02, "{}", REHEAT.widening_from(dry));
        assert_eq!(dry.widening_from(dry), 1.0);
    }

    #[test]
    fn hides_behind_the_aircraft() {
        let mut seen = [0.0; 3];

        plume().look(Vec3::new(0.3, 0.0, 0.0), Vec3::Z, 100.0, 0.5, &mut seen);
        assert_eq!(seen, [0.0; 3]);
    }
}
