//! The aircraft as something that takes up room: its skin's friction, the waves that its
//! volume makes past the speed of sound, and how a body turns in the wind.
use crate::linear::smooth_step;
use crate::loads::Load;
use crate::planform::Trapezoid;
use crate::view::View;
use glam::DVec3;
use std::f64::consts::PI;

/// Pieces that the length is cut into, for the area at each.
const STATIONS: usize = 240;
/// Ways round the aircraft that its waves are looked at from, over a half turn.
const TURNS: usize = 12;
/// Waves along the length that count. Shorter ones are steps in the model.
const HARMONICS: usize = 12;
/// Places along the length that a boom's curves are told at: every so many stations.
const STATIONS_A_PLACE: usize = 4;
/// Pieces that the depth at a pixel is cut into.
const DEEP: usize = 6;
/// The steepest that a skin is taken to face the wind.
const STEEPEST_FACE: f64 = 2.0;
/// How much of Munk's moment a real body turns with.
const MUNK_SHARE: f64 = 0.85;

/// Air that goes through the aircraft and not round it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Inlet {
    pub area_square_meters: f64,
    /// Where it goes in, metres aft of the model's origin
    pub at_meters: f64,
}

/// The skin that the air wets, square metres: from above and from beside, each piece of
/// it counted in the view that it faces, or shared by both.
pub fn wetted_area(above: &View, beside: &View) -> f64 {
    skin(above) + skin(beside)
}

fn skin(view: &View) -> f64 {
    let frame = &view.frame;
    let cell = frame.cell_meters;
    let mut total = 0.0;

    for row in 0..frame.rows - 1 {
        for column in 0..frame.columns - 1 {
            let pixel = row * frame.columns + column;
            let (aft, across) = (pixel + 1, pixel + frame.columns);

            if !view.is_hit(pixel) {
                continue;
            }

            for depths in [&view.near, &view.far] {
                let slope = |other: usize| {
                    if view.is_hit(other) { ((depths[other] - depths[pixel]) / cell).abs() } else { 0.0 }
                };
                let (aft, across) = (slope(aft).min(STEEPEST_FACE), slope(across));

                total += (1.0 + aft * aft + across * across).sqrt() / (1.0 + across) * cell * cell;
            }
        }
    }

    // And what faces the air between two things, about flat
    total + view.air.len() as f64 * 2.0 * cell * cell
}

/// Areas across the aircraft, one behind the other.
pub struct Sections {
    start: f64,
    step: f64,
    areas: Vec<f64>,
}

impl Sections {
    /// Cuts along the Mach cone's side, seen from one way round: `lean` is how far a cut
    /// goes aft for each metre up and right. Zero cuts straight across. A blunt end's wake
    /// or jet carries on as wide as it, as the air cannot turn in behind it.
    pub fn cut(above: &View, lean: [f64; 2]) -> Self {
        let frame = &above.frame;
        let place = |pixel: usize, up: f64| {
            let (row, column) = (pixel / frame.columns, pixel % frame.columns);

            frame.aft(column) - lean[0] * up - lean[1] * frame.across(row)
        };
        let hit: Vec<usize> = (0..above.near.len()).filter(|&pixel| above.thickness(pixel) > 0.0).collect();
        let (mut start, mut end) = (f64::INFINITY, f64::NEG_INFINITY);

        for &pixel in &hit {
            for up in [above.near[pixel], above.far[pixel]] {
                start = start.min(place(pixel, up));
                end = end.max(place(pixel, up));
            }
        }

        let step = ((end - start) / STATIONS as f64).max(1e-6);
        let mut areas = vec![0.0; STATIONS];

        for (index, &pixel) in hit.iter().enumerate() {
            let is_last = hit.get(index + 1).is_none_or(|next| next / frame.columns > pixel / frame.columns);

            let pieces = above.solids(pixel).flat_map(|[near, far]| {
                (0..DEEP).map(move |piece| (near, (far - near) / DEEP as f64, piece))
            });

            for (near, thickness, piece) in pieces {
                let across = thickness * frame.cell_meters;
                let up = near + thickness * (piece as f64 + 0.5);
                let at = (place(pixel, up) - start) / step;
                let station = (at as usize).min(STATIONS - 1);

                areas[station] += across * frame.cell_meters / step;

                if is_last {
                    // What is left of its own station, and all of the later ones
                    let half = frame.cell_meters / 2.0 / step;

                    areas[station] += across * (station as f64 + 1.0 - at - half).max(0.0);
                    areas[station + 1..].iter_mut().for_each(|area| *area += across);
                }
            }
        }

        Self { start, step, areas }
    }

    pub fn largest(&self) -> f64 {
        self.areas.iter().copied().fold(0.0, f64::max)
    }

    pub fn length(&self) -> f64 {
        self.step * STATIONS as f64
    }

    /// Takes the air that goes through off the areas, all of it from half of `over` aft of
    /// the inlet, and evenly more up to there.
    pub fn let_through(&mut self, inlet: Inlet, over: f64) {
        for (index, area) in self.areas.iter_mut().enumerate() {
            let aft = self.start + self.step * (index as f64 + 0.5) - inlet.at_meters;
            let share = if over > 0.0 { (aft / over + 0.5).clamp(0.0, 1.0) } else { f64::from(aft >= 0.0) };

            *area = (*area - inlet.area_square_meters * share).max(0.0);
        }
    }

    /// The area at each place from the nose, where there is none yet, to the tail: the mean
    /// of the stations round it.
    pub fn at_places(&self) -> Vec<f64> {
        let reach = STATIONS_A_PLACE / 2;
        let mean = |place: usize| {
            let middle = place * STATIONS_A_PLACE;
            let round = &self.areas[middle - reach..(middle + reach).min(STATIONS)];

            round.iter().sum::<f64>() / round.len() as f64
        };

        std::iter::once(0.0).chain((1..=STATIONS / STATIONS_A_PLACE).map(mean)).collect()
    }

    /// How much of some pushes is ahead of each of those places, each push as how far aft
    /// it is felt and how strong. Nothing at all is ahead of the first, and all of it of
    /// the last.
    pub fn shares_ahead(&self, pushes: impl Iterator<Item = (f64, f64)>) -> Vec<f64> {
        let places = STATIONS / STATIONS_A_PLACE;
        let step = self.length() / places as f64;
        let mut between = vec![0.0; places];

        for (aft, push) in pushes {
            between[(((aft - self.start) / step) as usize).min(places - 1)] += push;
        }

        let all: f64 = between.iter().sum();
        let mut ahead = 0.0;

        std::iter::once(0.0)
            .chain(between.iter().map(|push| {
                ahead += push / all;

                ahead
            }))
            .collect()
    }

    /// The drag of its waves over the dynamic pressure, square metres: von Kármán's, which
    /// is to the slope of the areas what a wing's induced drag is to its lift.
    fn wave_drag(&self) -> f64 {
        let length = self.length();
        let mut slopes = [0.0; HARMONICS];
        let mut last = 0.0;

        for (index, &area) in self.areas.iter().enumerate() {
            let angle = (1.0 - 2.0 * (index as f64) / STATIONS as f64).clamp(-1.0, 1.0).acos();
            let sine = angle.sin().max(1e-3);

            for (order, slope) in slopes.iter_mut().enumerate() {
                let order = (order + 1) as f64;
                let turn = if angle < 1e-3 { order } else { (order * angle).sin() / sine };

                *slope += (area - last) * turn * 4.0 / (PI * length * length);
            }

            last = area;
        }

        let squares: f64 =
            slopes.iter().enumerate().map(|(order, slope)| (order + 1) as f64 * slope * slope).sum();

        PI * length * length / 4.0 * squares
    }
}

/// The drag of the waves that an aircraft makes at a Mach number from one up, over the
/// dynamic pressure: its areas along the cones that sound spreads in, from all round it.
pub fn wave_drag(above: &View, mach: f64, inlet: Inlet) -> f64 {
    let beta = (mach * mach - 1.0).max(0.0).sqrt();
    let turns = if beta > 0.0 { TURNS } else { 1 };

    (0..turns)
        .map(|turn| {
            let angle = turn as f64 / TURNS as f64 * PI;
            let mut sections = Sections::cut(above, [beta * angle.cos(), beta * angle.sin()]);

            sections.let_through(inlet, 0.0);
            sections.wave_drag()
        })
        .sum::<f64>()
        / turns as f64
}

/// Friction and waves at a Mach number, square metres.
pub fn drag_area(wetted: f64, friction: f64, wave: f64, wing: &Trapezoid, mach: f64) -> f64 {
    let sweep = wing.sweep_at(0.25).abs();
    let cosine = sweep.cos().max(0.3);
    // Korn's drag divergence for the wing, and no later than a body's own
    let divergence = (0.87 / cosine - wing.thickness / (cosine * cosine)).min(0.97);

    // A fast boundary layer is hot, and so thin
    friction * (1.0 + 0.144 * mach * mach).powf(-0.65) * wetted
        + wave * smooth_step(divergence - 0.08, 1.05, mach)
}

/// The body by itself, without the wings.
#[derive(Clone, Copy, Debug)]
pub struct Body {
    pub length_meters: f64,
    pub cross_section_square_meters: f64,
    /// What the wind meets from the side, and how far aft the middle of that is
    pub side_area_square_meters: f64,
    pub side_area_at_meters: f64,
    /// A radian of air from the right, over the dynamic pressure
    pub sideslip: Load,
}

impl Body {
    /// Measures it from above, and from beside without its fins.
    pub fn measure(above: &View, beside: &View) -> Self {
        let whole = Sections::cut(above, [0.0; 2]);
        let (side_area_square_meters, side_area_at_meters) = profile(beside);
        let swept = Swept::read(beside);

        Self {
            length_meters: whole.length(),
            cross_section_square_meters: whole.largest(),
            side_area_square_meters,
            side_area_at_meters,
            // A long body turns broadside to the wind by itself (Munk)
            sideslip: Load {
                force: DVec3::NEG_X * 2.0 * swept.parted_area(),
                moment: DVec3::Y * 2.0 * swept.volume() * MUNK_SHARE,
            },
        }
    }
}

/// The air that a slender body moves aside in the wind across it, at each of its stations:
/// a circle's as high as the body is there, however wide that is.
struct Swept {
    step: f64,
    areas: Vec<f64>,
}

impl Swept {
    fn read(beside: &View) -> Self {
        let frame = &beside.frame;
        let area = |column: usize| {
            // A tailplane high over the body is not of it
            let (_, height) = (0..frame.rows).fold((0, 0), |(run, longest), row| {
                let run = if beside.is_hit(row * frame.columns + column) { run + 1 } else { 0 };

                (run, longest.max(run))
            });
            let height = height as f64;

            PI / 4.0 * (height * frame.cell_meters).powi(2)
        };

        Self { step: frame.cell_meters, areas: (0..frame.columns).map(area).collect() }
    }

    fn volume(&self) -> f64 {
        self.areas.iter().sum::<f64>() * self.step
    }

    /// The area where the wind across the body leaves it (DATCOM): it pushes only ahead
    /// of there.
    fn parted_area(&self) -> f64 {
        let count = self.areas.len();
        // Over a tenth of the length, or a step in the model would be the steepest
        let reach = count / 10;
        let fall = |at: usize| self.areas[at + reach] - self.areas[at];
        let steepest = (0..count - reach).min_by(|&one, &two| fall(one).total_cmp(&fall(two))).unwrap_or(0);
        let parted = 0.378 + 0.527 * steepest as f64 / count as f64;

        self.areas[((parted * count as f64) as usize).min(count - 1)]
    }
}

fn profile(beside: &View) -> (f64, f64) {
    let frame = &beside.frame;
    let seen: Vec<f64> = (0..frame.rows * frame.columns)
        .filter(|&pixel| beside.is_hit(pixel))
        .map(|pixel| frame.aft(pixel % frame.columns))
        .collect();

    (beside.silhouette(), seen.iter().sum::<f64>() / seen.len().max(1) as f64)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_body_of_least_waves_drags_as_sears_and_haack_say() {
        let largest: f64 = 2.0;
        let length = 20.0;
        let step = length / STATIONS as f64;
        let areas = (0..STATIONS)
            .map(|index| {
                let along: f64 = (index as f64 + 0.5) / STATIONS as f64;

                largest * (4.0 * along * (1.0 - along)).powf(1.5)
            })
            .collect();
        let got = Sections { start: 0.0, step, areas }.wave_drag();
        let exact = 9.0 * PI / 2.0 * (largest / length).powi(2);

        assert!((got / exact - 1.0).abs() < 0.03, "{got}, not {exact}");
    }
}
