//! What an aircraft may have on or open besides its own shape: its gear, a bay, a pylon, a
//! store. Each piece of it that sticks out drags by its kind, and by its size.
use crate::linear::smooth_step;
use crate::view::{Triangle, View};
use aeronautic_flight_data::Addition;
use glam::DVec3;
use std::f64::consts::PI;
use std::ops::Range;

/// How far apart the points are that a skin is measured by, and the cells they fall in.
const SPACING_METERS: f64 = 0.006;
const CELL_METERS: f64 = 0.01;
/// What is no further out of the clean aircraft than this is still in it.
const SKIN_METERS: f64 = 0.01;

/// Drags over the area seen from ahead (Raymer's table for a landing gear): a wheel, a
/// round strut, and what is neither round nor long.
const WHEEL_DRAG: f64 = 0.25;
const STRUT_DRAG: f64 = 0.3;
const BLUFF_DRAG: f64 = 1.2;
/// How much the pieces of a gear, and a store and what it hangs from, add to each other.
const CLUTTER: f64 = 1.2;
const BESIDE: f64 = 1.3;
/// Something this many times as long as it is wide drags by its skin.
const LEAST_SLENDER: f64 = 3.0;
/// How much more waves a store makes than the best body of its length and section.
const WAVE_SHARE: f64 = 2.0;

/// Drag of a hole over its opening, where the air jumps over it, and where it is so long
/// for its depth that the air dives into it: guesses, from the size of what is published.
const OPEN_HOLE: f64 = 0.02;
const CLOSED_HOLE: f64 = 0.05;
const OPEN_BELOW: f64 = 8.0;
const CLOSED_FROM: f64 = 14.0;
/// A hole is at least this deep.
const DEEP_METERS: f64 = 0.08;

const WHEELS: [&str; 3] = ["wheel", "tire", "tyre"];
const STRUTS: [&str; 7] = ["strut", "oleo", "leg", "brace", "jack", "stay", "rod"];

/// One node of the model, where it is with the addition on.
#[derive(Clone, Debug)]
pub struct Piece {
    pub name: String,
    pub triangles: Vec<Triangle>,
}

impl Piece {
    pub(crate) fn is_wheel(&self) -> bool {
        self.is_named(&WHEELS)
    }

    fn is_named(&self, words: &[&str]) -> bool {
        let name = self.name.to_lowercase();

        words.iter().any(|word| name.contains(word))
    }
}

/// What changes on the aircraft.
#[derive(Clone, Debug, Default)]
pub struct Change {
    pub name: String,
    /// What moved, or was not there
    pub pieces: Vec<Piece>,
    /// What stayed where it is on the clean aircraft, if not all of it did
    pub left: Option<Vec<Triangle>>,
    /// What it weighs, which its shape does not say
    pub mass_kilograms: f64,
}

/// A change's drag, in the parts that it was worked out from, square metres.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Drags {
    /// Slower than about Mach 0.6
    pub wheels: f64,
    pub struts: f64,
    pub bluff: f64,
    pub skin: f64,
    pub holes: f64,
}

/// Everything that pushes, summed with where it does.
#[derive(Clone, Copy, Default)]
struct Pushes {
    size: f64,
    turn: DVec3,
}

impl Pushes {
    fn add(&mut self, size: f64, place: DVec3) {
        self.size += size;
        self.turn += place * size;
    }

    fn place(&self, centre: DVec3) -> [f32; 3] {
        if self.size > 0.0 { (self.turn / self.size - centre).as_vec3().to_array() } else { [0.0; 3] }
    }
}

/// What shows of a piece outside of the clean aircraft.
pub(crate) struct Shown {
    pub points: Vec<DVec3>,
    /// Its skin, square metres
    skin: f64,
}

impl Shown {
    pub fn of(piece: &Piece, clean: &View) -> Self {
        let is_out = |point: &DVec3| {
            clean.frame.pixel(point.z, point.x).is_none_or(|pixel| {
                !clean.is_hit(pixel)
                    || point.y < clean.near[pixel] - SKIN_METERS
                    || point.y > clean.far[pixel] + SKIN_METERS
            })
        };
        let mut shown = Self { points: Vec::new(), skin: 0.0 };

        for triangle in &piece.triangles {
            let (points, each) = spread(triangle);
            let before = shown.points.len();

            shown.points.extend(points.filter(is_out));
            shown.skin += (shown.points.len() - before) as f64 * each;
        }

        shown
    }

    pub fn middle(&self) -> DVec3 {
        self.points.iter().sum::<DVec3>() / self.points.len().max(1) as f64
    }

    fn corners(&self) -> [DVec3; 2] {
        let least = self.points.iter().copied().fold(DVec3::INFINITY, DVec3::min);
        let most = self.points.iter().copied().fold(DVec3::NEG_INFINITY, DVec3::max);

        if self.points.is_empty() { [DVec3::ZERO; 2] } else { [least, most] }
    }

    /// The middle of the box round it, however its points are spread.
    pub fn box_middle(&self) -> DVec3 {
        let [least, most] = self.corners();

        (least + most) / 2.0
    }

    pub fn size(&self) -> DVec3 {
        let [least, most] = self.corners();

        most - least
    }
}

/// Points all over a triangle, and the area that each stands for.
fn spread([first, second, third]: &Triangle) -> (impl Iterator<Item = DVec3>, f64) {
    let (along, across) = (*second - *first, *third - *first);
    let longest = along.length().max(across.length()).max((across - along).length());
    let count = ((longest / SPACING_METERS).ceil() as usize).max(1);
    let area = along.cross(across).length() / 2.0 / (count * count) as f64;
    let first = *first;
    let at = move |one: f64, two: f64| first + (along * one + across * two) / count as f64;
    let points = (0..count).flat_map(move |one| {
        (0..count - one).flat_map(move |two| {
            let (from, to) = (one as f64, two as f64);
            let upright = at(from + 1.0 / 3.0, to + 1.0 / 3.0);
            // The one between it and the next, but at the far side
            let turned = (one + two + 1 < count).then(|| at(from + 2.0 / 3.0, to + 2.0 / 3.0));

            [Some(upright), turned].into_iter().flatten()
        })
    });

    (points, area)
}

/// The area that points cover, seen along one axis: they are laid on the two others.
fn seen(points: &[DVec3], lay: impl Fn(&DVec3) -> [f64; 2]) -> f64 {
    let mut cells: Vec<[i32; 2]> =
        points.iter().map(|point| lay(point).map(|at| (at / CELL_METERS).floor() as i32)).collect();

    cells.sort_unstable();
    cells.dedup();

    cells.len() as f64 * CELL_METERS * CELL_METERS
}

/// Which pieces are seen from ahead: the area of each that none before it hides.
fn seen_from_ahead(shown: &[Shown]) -> Vec<f64> {
    let mut cells: Vec<([i32; 2], f64, usize)> = shown
        .iter()
        .enumerate()
        .flat_map(|(piece, shown)| {
            shown.points.iter().map(move |point| {
                ([point.x, point.y].map(|at| (at / CELL_METERS).floor() as i32), point.z, piece)
            })
        })
        .collect();
    let mut areas = vec![0.0; shown.len()];

    cells.sort_unstable_by(|one, two| one.0.cmp(&two.0).then(one.1.total_cmp(&two.1)));
    cells.dedup_by_key(|(cell, ..)| *cell);

    for (.., piece) in cells {
        areas[piece] += CELL_METERS * CELL_METERS;
    }

    areas
}

/// How much a flat plate or a slender body is pushed across the wind, for each radian,
/// `width` across it: slender theory's while it is long, and Helmbold's from there.
fn across(area: f64, width: f64) -> f64 {
    let aspect = width * width / area.max(1e-6);

    area * 2.0 * PI * aspect / (2.0 + (4.0 + aspect * aspect).sqrt())
}

/// How much more a bluff body drags towards the speed of sound and past it.
fn bluff_at(mach: f64) -> f64 {
    1.0 + 0.5 * smooth_step(0.6, 1.1, mach)
}

/// A piece's drag, which is a skin's and its waves', or else a bluff body's.
struct Drag {
    skin: f64,
    waves: f64,
    bluff: f64,
}

impl Drag {
    fn at(&self, mach: f64) -> f64 {
        self.skin * (1.0 + 0.144 * mach * mach).powf(-0.65)
            + self.waves * smooth_step(0.85, 1.1, mach)
            + self.bluff * bluff_at(mach)
    }
}

fn drag_of(piece: &Piece, shown: &Shown, ahead: f64, friction: f64, drags: &mut Drags) -> Drag {
    let length = shown.size().z;
    let slenderness = length / (4.0 * ahead / PI).sqrt().max(1e-3);
    let bluff = |share: f64, total: &mut f64| {
        let bluff = share * CLUTTER * ahead;

        *total += bluff;

        Drag { skin: 0.0, waves: 0.0, bluff }
    };

    if piece.is_wheel() {
        return bluff(WHEEL_DRAG, &mut drags.wheels);
    }
    if piece.is_named(&STRUTS) {
        return bluff(STRUT_DRAG, &mut drags.struts);
    }
    if slenderness < LEAST_SLENDER {
        return bluff(BLUFF_DRAG, &mut drags.bluff);
    }

    // Hoerner's for a streamlined body
    let form = 1.0 + 1.5 / slenderness.powf(1.5) + 7.0 / slenderness.powi(3);
    let skin = friction * form * BESIDE * shown.skin;

    drags.skin += skin;

    // Sears and Haack's
    Drag { skin, waves: WAVE_SHARE * 4.5 * PI * (ahead / length).powi(2), bluff: 0.0 }
}

/// A stretch of a hole along one row of the view from above.
struct Gap {
    row: usize,
    columns: Range<usize>,
    depth_meters: f64,
}

/// What a change leaves open in the clean aircraft, from below or from above: every
/// stretch of it, row by row.
fn gaps(clean: &View, left: &[Triangle]) -> [Vec<Gap>; 2] {
    let open = View::draw(clean.frame, left);

    [true, false].map(|is_below| {
        let skin = |view: &View, pixel: usize| if is_below { view.near[pixel] } else { -view.far[pixel] };
        let depth = |pixel: usize| {
            if !clean.is_hit(pixel) {
                return 0.0;
            }
            // With nothing left there it goes as deep as the aircraft
            let most = clean.thickness(pixel);

            if open.is_hit(pixel) { (skin(&open, pixel) - skin(clean, pixel)).min(most) } else { most }
        };
        let mut gaps = Vec::new();

        for row in 0..clean.frame.rows {
            let start = row * clean.frame.columns;
            let depths: Vec<f64> = (start..start + clean.frame.columns).map(depth).collect();
            let mut column = 0;

            for run in depths.chunk_by(|one, two| (*one > DEEP_METERS) == (*two > DEEP_METERS)) {
                let columns = column..column + run.len();

                column = columns.end;
                if run[0] > DEEP_METERS {
                    gaps.push(Gap { row, columns, depth_meters: run.iter().sum::<f64>() / run.len() as f64 });
                }
            }
        }

        gaps
    })
}

/// Holes that a change leaves in the clean aircraft, from below or above.
fn holes(clean: &View, left: &[Triangle], pushes: &mut Pushes) {
    let cell = clean.frame.cell_meters;

    for (gaps, skin) in gaps(clean, left).iter().zip([&clean.near, &clean.far]) {
        for Gap { row, columns, depth_meters } in gaps {
            let length = columns.len() as f64 * cell;
            let dives = smooth_step(OPEN_BELOW, CLOSED_FROM, length / depth_meters);
            let share = OPEN_HOLE + (CLOSED_HOLE - OPEN_HOLE) * dives;
            let middle = columns.start + columns.len() / 2;
            let up = skin[row * clean.frame.columns + middle];

            pushes.add(
                share * length * cell,
                DVec3::new(clean.frame.across(*row), up, clean.frame.aft(middle)),
            );
        }
    }
}

/// One hole: how long it is along the wind, how wide across it and how deep, on average.
#[derive(Clone, Copy, Debug)]
pub(crate) struct Opening {
    pub length_meters: f64,
    pub width_meters: f64,
    pub depth_meters: f64,
}

impl Opening {
    pub fn area(&self) -> f64 {
        self.length_meters * self.width_meters
    }
}

/// The holes that a change leaves, each whole.
pub(crate) fn openings(clean: &View, left: &[Triangle]) -> Vec<Opening> {
    gaps(clean, left).iter().flat_map(|gaps| join(gaps, clean.frame.cell_meters)).collect()
}

/// Puts together the stretches that touch from one row to the next.
fn join(gaps: &[Gap], cell: f64) -> Vec<Opening> {
    let mut holes: Vec<usize> = (0..gaps.len()).collect();
    let mut before = 0;

    // They are in the order of their rows, so those of the row before are just behind
    for (index, gap) in gaps.iter().enumerate() {
        while gaps[before].row + 1 < gap.row {
            before += 1;
        }
        for (other, touching) in gaps.iter().enumerate().take(index).skip(before) {
            let is_touching = touching.row < gap.row
                && touching.columns.start < gap.columns.end
                && gap.columns.start < touching.columns.end;

            if is_touching {
                let (one, two) = (root(&holes, other), root(&holes, index));

                holes[one.max(two)] = one.min(two);
            }
        }
    }

    (0..gaps.len())
        .filter(|&hole| holes[hole] == hole)
        .map(|hole| {
            let mut rows = Vec::new();
            let (mut cells, mut deep) = (0.0, 0.0);

            for gap in (0..gaps.len()).filter(|&index| root(&holes, index) == hole).map(|index| &gaps[index])
            {
                rows.push(gap.row);
                cells += gap.columns.len() as f64;
                deep += gap.columns.len() as f64 * gap.depth_meters;
            }
            rows.dedup();

            let width_meters = rows.len() as f64 * cell;

            Opening {
                length_meters: cells * cell * cell / width_meters,
                width_meters,
                depth_meters: deep / cells,
            }
        })
        .collect()
}

/// The first stretch of the hole that one is of.
fn root(holes: &[usize], mut index: usize) -> usize {
    while holes[index] != index {
        index = holes[index];
    }

    index
}

/// All of the pieces' skin, out in the air or not: the mass is taken to be in its middle.
fn skin(pieces: &[Piece]) -> Pushes {
    let mut pushes = Pushes::default();

    for [first, second, third] in pieces.iter().flat_map(|piece| &piece.triangles) {
        let area = (*second - *first).cross(*third - *first).length() / 2.0;

        pushes.add(area, (*first + *second + *third) / 3.0);
    }

    pushes
}

/// Works out what a change does to the air round the clean aircraft, `clean` from above.
pub fn measure(
    change: &Change,
    clean: &View,
    machs: &[f64],
    centre: DVec3,
    friction: f64,
) -> (Addition, Drags) {
    let shown: Vec<Shown> = change.pieces.iter().map(|piece| Shown::of(piece, clean)).collect();
    let ahead = seen_from_ahead(&shown);
    let mut drags = Drags::default();
    let mut total = vec![0.0; machs.len()];
    let (mut pull, mut side, mut up) = (Pushes::default(), Pushes::default(), Pushes::default());

    for ((piece, shown), ahead) in change.pieces.iter().zip(&shown).zip(ahead) {
        let size = shown.size();

        if shown.points.is_empty() || size.z < 1e-3 {
            continue;
        }

        let drag = drag_of(piece, shown, ahead, friction, &mut drags);
        let middle = shown.middle();
        // A slender body is pushed where it starts, and a plate a quarter of its chord in
        let quarter = middle - DVec3::Z * size.z / 4.0;

        pull.add(drag.at(0.0), middle);
        side.add(across(seen(&shown.points, |point| [point.z, point.y]), size.y), quarter);
        up.add(across(seen(&shown.points, |point| [point.z, point.x]), size.x), quarter);

        for (total, mach) in total.iter_mut().zip(machs) {
            *total += drag.at(*mach);
        }
    }

    let mut open = Pushes::default();

    if let Some(left) = &change.left {
        holes(clean, left, &mut open);
    }
    drags.holes = open.size;
    pull.size += open.size;
    pull.turn += open.turn;

    let addition = Addition {
        name: change.name.clone(),
        drag_square_meters: total.iter().map(|drag| (drag + open.size) as f32).collect(),
        drag_at_meters: pull.place(centre),
        side_square_meters: side.size as f32,
        side_at_meters: side.place(centre),
        up_square_meters: up.size as f32,
        up_at_meters: up.place(centre),
        mass_kilograms: change.mass_kilograms as f32,
        mass_at_meters: skin(&change.pieces).place(centre),
    };

    (addition, drags)
}
