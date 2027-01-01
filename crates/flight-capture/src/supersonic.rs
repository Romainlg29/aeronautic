//! Faster than sound: Carlson and Middleton's grid (NASA TN D-2570), marched aft. Each
//! box of the aircraft seen from above feels only those in the cone ahead of it.
//!
//! It is flat, so of a fin it says how much its lift changes, and no more. What is behind
//! something else from above has a grid of its own: see docs/design/flight-capture.md.
use crate::controls::{Panels, Turned};
use crate::fins::Fins;
use crate::loads::{Load, Motion};
use crate::planform::{Planform, STRIPS, longest};
use crate::spread::Strips;
use crate::view::{Side, View};
use glam::DVec3;
use std::f64::consts::PI;

/// Boxes from the middle to the tip.
const BOXES: usize = 72;

/// The motions that a flat aircraft feels.
const FELT: [Motion; 8] = [
    Motion::Alpha,
    Motion::PitchRate,
    Motion::Pull,
    Motion::Flaps,
    Motion::Leading,
    Motion::Built,
    Motion::RollRate,
    Motion::Roll,
];
const ALIKE: usize = 6;
const BUILT: usize = 5;

type Each = [f64; FELT.len()];

struct Box {
    column: usize,
    row: usize,
    /// How steeply each motion sends the air up at it
    upwash: Each,
}

/// The right half of something flat, in boxes as long as sound takes to go across one.
struct Grid {
    boxes: Vec<Box>,
    columns: usize,
    width_meters: f64,
    length_meters: f64,
    /// How far aft the first one starts
    start: f64,
    beta: f64,
}

impl Grid {
    /// The right half of an aircraft, turned by its parts. Its first layer is all that is
    /// seen from above, and each further one what that many stretches hide.
    fn over(flat: &Flat, layer: usize, mach: f64, centre: DVec3) -> Self {
        let above = flat.above;
        let frame = &above.frame;
        let beta = (mach * mach - 1.0).sqrt();
        let semispan = frame.origin[1].abs().max(frame.rows as f64 * frame.cell_meters + frame.origin[1]);
        let width_meters = semispan / BOXES as f64;
        let length_meters = width_meters * beta;
        let columns = (frame.columns as f64 * frame.cell_meters / length_meters).ceil() as usize;
        let mut grid =
            Self { boxes: Vec::new(), columns, width_meters, length_meters, start: frame.origin[0], beta };

        for column in 0..columns {
            for row in 0..BOXES {
                let mut each = Box { column, row, upwash: Each::default() };
                let place = grid.place(&each);
                let is_hit = |out: f64| frame.pixel(place.z, out).is_some_and(|pixel| above.is_hit(pixel));

                if !is_hit(place.x) && !is_hit(-place.x) {
                    continue;
                }

                let stacked = flat.planform.stacked(place.x, place.z);
                // Where nothing is over anything, whatever turns there is what is seen
                let (height, reach) = match stacked.get(layer) {
                    Some(section) => (section.middle_height(), section.clear_meters),
                    None if layer == 0 => (0.0, f64::INFINITY),
                    None => continue,
                };
                let turned = Turned {
                    built: flat.planform.built_at(place.x, place.z, layer),
                    ..flat.parts.over(Side::Above, &[place + DVec3::Y * height], reach)
                };

                each.upwash = upwash(place - centre, turned);
                grid.boxes.push(each);
            }
        }

        grid
    }

    /// The middle of a box.
    fn place(&self, each: &Box) -> DVec3 {
        DVec3::new(
            (each.row as f64 + 0.5) * self.width_meters,
            0.0,
            self.start + (each.column as f64 + 0.5) * self.length_meters,
        )
    }

    /// How hard each box is sucked up, over the dynamic pressure.
    ///
    /// A box alone rings from one to the next, so each is looked at a column further too,
    /// and holds three quarters of the one and a quarter of the other.
    fn march(&self) -> Vec<Each> {
        let influence = Influence::new(self.columns + 1, BOXES);
        // A column of nothing after the last
        let mut strengths = vec![[0.0; FELT.len()]; (self.columns + 1) * BOXES];
        let mut answers = Vec::with_capacity(self.boxes.len());

        for column in self.boxes.chunk_by(|one, two| one.column == two.column) {
            let here = column[0].column;
            let seen_from = |aft: usize, strengths: &[Each]| {
                column.iter().map(|each| self.felt(&influence, strengths, each, aft)).collect::<Vec<_>>()
            };
            let first = seen_from(here, &strengths);

            for (each, answer) in column.iter().zip(&first) {
                strengths[here * BOXES + each.row] = *answer;
            }

            let second = seen_from(here + 1, &strengths);

            for ((each, one), two) in column.iter().zip(&first).zip(&second) {
                let answer = std::array::from_fn(|motion| 0.75 * one[motion] + 0.25 * two[motion]);

                strengths[here * BOXES + each.row] = answer;
                answers.push(answer);
            }
        }

        answers
    }

    /// Where it is pushed up at a small angle of attack, on both sides.
    fn lift(&self) -> Vec<Pushed> {
        self.boxes
            .iter()
            .zip(self.march())
            .flat_map(|(each, answer)| {
                let place = self.place(each);

                [place.x, -place.x].map(|right| Pushed { at: [place.z, right], up: answer[0] })
            })
            .collect()
    }

    /// What a box would hold in some column, by all that is ahead of there.
    fn felt(&self, influence: &Influence, strengths: &[Each], each: &Box, column: usize) -> Each {
        let mut felt = [0.0; FELT.len()];

        for ahead in 0..column {
            let reach = column - ahead;

            for other in each.row.saturating_sub(reach)..(each.row + reach + 1).min(BOXES) {
                let strength = &strengths[ahead * BOXES + other];

                if strength[0] == 0.0 {
                    continue;
                }

                let own = influence.of(reach, each.row.abs_diff(other));
                let image = influence.of(reach, each.row + other + 1);

                for motion in 0..FELT.len() {
                    let sign = if motion < ALIKE { 1.0 } else { -1.0 };

                    felt[motion] += (own + sign * image) * strength[motion];
                }
            }
        }

        std::array::from_fn(|motion| 4.0 / self.beta * each.upwash[motion] + felt[motion] / PI)
    }
}

/// What a box's lift does to the air behind it, by how many boxes aft and across.
struct Influence {
    across: usize,
    values: Vec<f64>,
}

impl Influence {
    fn new(aft: usize, across: usize) -> Self {
        let across = across * 2 + 1;
        let edge = |aft: f64, across: f64| (aft * aft - across * across).max(0.0).sqrt() / (aft * across);
        let value = |index: usize| {
            let (aft, across) = ((index / across) as f64 + 0.5, (index % across) as f64);

            edge(aft, across - 0.5) - edge(aft, across + 0.5)
        };

        Self { across, values: (0..(aft + 1) * across).map(value).collect() }
    }

    fn of(&self, aft: usize, across: usize) -> f64 {
        if across > aft { 0.0 } else { self.values[aft * self.across + across] }
    }
}

/// What one motion does to a flat aircraft, and to each strip of its right side.
pub struct Felt {
    pub motion: Motion,
    pub load: Load,
    /// How far its lift leans forward on how the wing is built, both sides, square metres
    pub on_built: f64,
    pub strips: Strips,
}

/// An aircraft as flat as it is faster than sound.
#[derive(Clone, Copy)]
pub struct Flat<'a> {
    pub above: &'a View,
    pub parts: &'a Panels,
    pub planform: &'a Planform,
}

impl Flat<'_> {
    /// What is seen from above, and then what that hides, layer after layer.
    fn grids(&self, mach: f64, centre: DVec3) -> impl Iterator<Item = Grid> {
        (0..)
            .map(move |layer| Grid::over(self, layer, mach, centre))
            .take_while(|grid| !grid.boxes.is_empty())
    }

    /// What it feels of each motion that it does feel.
    pub fn solve(&self, mach: f64, centre: DVec3) -> Vec<Felt> {
        let mut felt = FELT.map(|motion| Felt {
            motion,
            load: Load::default(),
            on_built: 0.0,
            strips: Strips::default(),
        });

        for (layer, grid) in self.grids(mach, centre).enumerate() {
            add(&mut felt, &grid, centre, self.planform, layer > 0);
        }

        for (index, each) in felt.iter_mut().enumerate() {
            each.load = if index < ALIKE { each.load.both_alike() } else { each.load.both_opposed() };
        }

        felt.into()
    }

    /// Where it carries its lift at a small angle of attack, on both sides.
    pub fn lift(&self, mach: f64) -> Vec<Pushed> {
        self.grids(mach, DVec3::ZERO).flat_map(|grid| grid.lift()).collect()
    }
}

/// A push up somewhere on the aircraft.
pub struct Pushed {
    /// How far aft and right, metres
    pub at: [f64; 2],
    pub up: f64,
}

fn upwash(place: DVec3, turned: Turned) -> Each {
    FELT.map(|motion| match motion {
        Motion::Pull => turned.pull,
        Motion::Flaps => turned.flaps,
        Motion::Leading => turned.leading,
        Motion::Built => turned.built,
        Motion::Roll => turned.roll,
        _ => motion.air(place).y,
    })
}

/// How much of a flat plate's lift the body has between its wings, and where it starts.
struct Carried {
    out: f64,
    aft: f64,
    share: f64,
}

impl Carried {
    /// Slender theory's: a round body's wings lift `1 - r² + r⁴` of what they would with a
    /// plate for a body, `r` the body's share of the span. The wings themselves have as much
    /// either way, and so has the nose.
    fn of(planform: &Planform) -> Self {
        let none = Self { out: 0.0, aft: 0.0, share: 1.0 };
        let wing = planform.sections.iter().find(|section| section.strip == planform.root);
        let (Some(wing), Some(body)) = (wing, longest(&planform.sections, 0)) else { return none };

        if planform.root == 0 {
            return none;
        }

        let out = planform.strips[planform.root].inner;
        let radius = out / planform.strips[STRIPS - 1].outer;
        let square = radius * radius;
        let plate = 2.0 / PI * (radius.asin() + radius * (1.0 - square).sqrt()) - square;
        // A body that is wider than it is high is that much of a plate
        let round = (body.thickness_meters / (2.0 * out)).min(1.0);

        Self { out, aft: wing.leading[0], share: 1.0 - round * (square - square * square) / plate }
    }

    fn share_at(&self, place: DVec3) -> f64 {
        if place.x < self.out && place.z > self.aft { self.share } else { 1.0 }
    }
}

/// Adds what one grid's right half feels. A strip has only its longest stretch, and what
/// else is over it goes with the rest of the side.
fn add(felt: &mut [Felt], grid: &Grid, centre: DVec3, planform: &Planform, is_hidden: bool) {
    let carried = Carried::of(planform);

    for (each_box, answer) in grid.boxes.iter().zip(grid.march()) {
        let inner = each_box.row as f64 * grid.width_meters;
        let place = grid.place(each_box);
        let answer = answer.map(|push| push * carried.share_at(place));

        for (each, push) in felt.iter_mut().zip(answer) {
            // The body's height does nothing to a push straight up
            let up = push * grid.width_meters * grid.length_meters;

            each.load += Load::at(place - centre, DVec3::Y * up);
            each.on_built -= 2.0 * up * each_box.upwash[BUILT];
        }

        // A box may lie over the edge of a strip
        for (index, strip) in planform.strips.iter().enumerate() {
            let over = strip.outer.min(inner + grid.width_meters) - strip.inner.max(inner);

            if over > 0.0 {
                let entry = if is_hidden || planform.is_apart(index, place.z) { STRIPS } else { index };

                for (each, push) in felt.iter_mut().zip(answer) {
                    each.strips[entry] += push * over * grid.length_meters;
                }
            }
        }
    }
}

/// How much a fin lifts for each radian, over its area. What it stands on mirrors it.
pub fn fin_slope(fins: &Fins, mach: f64) -> f64 {
    let beta = (mach * mach - 1.0).sqrt();
    let width_meters = fins.height_meters / BOXES as f64;
    let length_meters = width_meters * beta;
    let sweep = fins.sweep_radians.tan();
    let chord = |up: f64| fins.root_chord_meters + (fins.tip_chord_meters - fins.root_chord_meters) * up;
    let long = fins.root_chord_meters.max(sweep * fins.height_meters + fins.tip_chord_meters);
    let columns = (long / length_meters).ceil() as usize;
    let mut boxes = Vec::new();

    for column in 0..columns {
        for row in 0..BOXES {
            let up = (row as f64 + 0.5) / BOXES as f64;
            let aft = (column as f64 + 0.5) * length_meters - sweep * up * fins.height_meters;

            if aft >= 0.0 && aft < chord(up) {
                boxes.push(Box { column, row, upwash: upwash(DVec3::ZERO, Turned::default()) });
            }
        }
    }

    let area = boxes.len() as f64;
    let grid = Grid { boxes, columns, width_meters, length_meters, start: 0.0, beta };

    grid.march().iter().map(|answer| answer[0]).sum::<f64>() / area.max(1.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A fin whose mirrored whole is a delta of a sweep.
    fn delta(sweep_radians: f64) -> Fins {
        Fins {
            count: 1,
            up: 1.0,
            offset_meters: 0.0,
            cant_radians: 0.0,
            root_meters: 0.0,
            height_meters: 1.0,
            root_chord_meters: sweep_radians.tan(),
            tip_chord_meters: 1e-6,
            leading_meters: 0.0,
            sweep_radians,
        }
    }

    /// The complete elliptic integral of the second kind, of what is left of its modulus.
    fn elliptic(complement: f64) -> f64 {
        let steps = 2000;

        (0..steps)
            .map(|step| {
                let sine = ((step as f64 + 0.5) / steps as f64 * PI / 2.0).sin();

                (1.0 - (1.0 - complement * complement) * sine * sine).sqrt()
            })
            .sum::<f64>()
            * PI
            / 2.0
            / steps as f64
    }

    #[test]
    fn lifts_as_a_delta_does_exactly() {
        for (sweep, mach) in [(70.0_f64, 1.5_f64), (60.0, 1.3), (60.0, 1.6), (50.0, 2.0), (45.0, 3.0)] {
            let cotangent = 1.0 / sweep.to_radians().tan();
            let beta = (mach * mach - 1.0).sqrt();
            let edge = beta * cotangent;
            // Stewart (1946), with its edges behind the cone of its nose, and Ackeret ahead of it
            let exact = if edge < 1.0 { 2.0 * PI * cotangent / elliptic(edge) } else { 4.0 / beta };
            let got = fin_slope(&delta(sweep.to_radians()), mach);

            println!("{sweep} {mach}: {got} {exact}");
            assert!((got / exact - 1.0).abs() < 0.05, "{sweep} at Mach {mach}: {got}, not {exact}");
        }
    }
}
