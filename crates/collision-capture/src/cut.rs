//! Triangles cut at planes across an axis, and the plane that splits a piece best.
use crate::hull::{Hull, Limits, mirror};
use aeronautic_flight_capture::{Triangle, at_once};
use glam::DVec3;

/// How many places a piece is tried to be cut at along each axis.
const SLABS: usize = 48;
/// Good enough to compare volumes by.
const ROUGH: Limits = Limits { tolerance_meters: 0.004, most_vertices: 96 };

/// Where a piece is cut, and the volume that it saves its hulls.
#[derive(Clone, Copy, Debug)]
pub struct Cut {
    pub axis: usize,
    pub at_meters: f64,
    pub saved: f64,
}

/// A part of the aircraft, by its triangles.
#[derive(Clone, Debug)]
pub struct Piece {
    pub triangles: Vec<Triangle>,
    /// Places all over the inside of it
    pub inside: Vec<DVec3>,
    /// Whether it lies across the middle of an even aircraft: it then has the right half
    /// of its triangles, and the left is their mirror image
    pub is_middle: bool,
    /// How many times it is on the aircraft: 2 with a mirror image on the left
    pub count: usize,
}

pub fn volume(points: &[DVec3], limits: Limits) -> f64 {
    Hull::new(points, limits).map_or(0.0, |hull| hull.volume())
}

/// The points and, for a piece across the middle, their mirror images.
fn on_both_sides(mut points: Vec<DVec3>, is_middle: bool) -> Vec<DVec3> {
    if is_middle {
        points.extend_from_within(..);

        let half = points.len() / 2;

        for point in &mut points[half..] {
            *point = mirror(*point);
        }
    }

    points
}

/// What of a convex polygon is on one side of a plane: past it, or with a `side` of -1
/// before it.
fn clip(polygon: &[DVec3], axis: usize, at: f64, side: f64, clipped: &mut Vec<DVec3>) {
    clipped.clear();

    for (index, one) in polygon.iter().enumerate() {
        let two = polygon[(index + 1) % polygon.len()];
        let (from, to) = ((one[axis] - at) * side, (two[axis] - at) * side);

        if from >= 0.0 {
            clipped.push(*one);
        }
        if (from > 0.0 && to < 0.0) || (from < 0.0 && to > 0.0) {
            let mut crossing = one.lerp(two, from / (from - to));

            crossing[axis] = at;
            clipped.push(crossing);
        }
    }
}

/// The triangles on one side of a plane, cut along it.
pub fn beyond(triangles: &[Triangle], axis: usize, at: f64, side: f64) -> Vec<Triangle> {
    let mut clipped = Vec::new();
    let mut kept = Vec::new();

    for triangle in triangles {
        if triangle.iter().all(|corner| (corner[axis] - at) * side >= 0.0) {
            kept.push(*triangle);
            continue;
        }

        clip(triangle, axis, at, side, &mut clipped);
        kept.extend((2..clipped.len()).map(|last| [clipped[0], clipped[last - 1], clipped[last]]));
    }

    kept
}

/// The corners of what is in each of some slabs of the same width, from `low` on.
fn in_slabs(piece: &Piece, axis: usize, low: f64, width: f64) -> Vec<Vec<DVec3>> {
    let mut slabs = vec![Vec::new(); SLABS];
    let slab_of = |at: f64| (((at - low) / width) as usize).min(SLABS - 1);
    let (mut upper, mut inside) = (Vec::new(), Vec::new());

    for at in &piece.inside {
        slabs[slab_of(at[axis])].push(*at);
    }

    for triangle in &piece.triangles {
        let ends = triangle.map(|corner| corner[axis]);
        let first = slab_of(ends[0].min(ends[1]).min(ends[2]));
        let last = slab_of(ends[0].max(ends[1]).max(ends[2]));

        if first == last {
            slabs[first].extend(triangle);
            continue;
        }

        for (slab, points) in slabs.iter_mut().enumerate().take(last + 1).skip(first) {
            clip(triangle, axis, low + slab as f64 * width, 1.0, &mut upper);
            clip(&upper, axis, low + (slab + 1) as f64 * width, -1.0, &mut inside);
            points.extend(&inside);
        }
    }

    slabs
}

/// The volumes of what is in the first slabs together: in the first, the first two, …
fn growing<'a>(slabs: impl Iterator<Item = &'a Vec<DVec3>>, is_middle: bool) -> Vec<f64> {
    let mut points: Vec<DVec3> = Vec::new();

    slabs
        .map(|slab| {
            points.extend(slab);

            let hull = Hull::new(&on_both_sides(points.clone(), is_middle), ROUGH);

            // Only the corners matter to those that follow
            if let Some(hull) = &hull {
                points.clone_from(&hull.vertices);
            }

            hull.map_or(0.0, |hull| hull.volume())
        })
        .collect()
}

impl Piece {
    pub fn points(&self) -> Vec<DVec3> {
        on_both_sides(self.triangles.iter().flatten().chain(&self.inside).copied().collect(), self.is_middle)
    }

    /// The best plane across an axis, if any saves something.
    fn best_across(&self, axis: usize) -> Option<Cut> {
        let ends = self.triangles.iter().flatten().map(|corner| corner[axis]);
        let (low, high) =
            ends.fold((f64::INFINITY, f64::NEG_INFINITY), |(low, high), at| (low.min(at), high.max(at)));
        // Out from the middle, both sides are cut off at once
        let is_mirrored = self.is_middle && axis == 0;
        let low = if is_mirrored { 0.0 } else { low };
        let width = (high - low) / SLABS as f64;

        if width < 1e-4 {
            return None;
        }

        let slabs: Vec<Vec<DVec3>> = in_slabs(self, axis, low, width)
            .into_iter()
            .map(|points| Hull::new(&points, ROUGH).map_or(points, |hull| hull.vertices))
            .collect();
        let before = growing(slabs.iter(), self.is_middle);
        let mut after = growing(slabs.iter().rev(), self.is_middle && !is_mirrored);

        after.reverse();

        let sides = if is_mirrored { 2.0 } else { 1.0 };
        let whole = before[SLABS - 1];

        (1..SLABS)
            .map(|slab| Cut {
                axis,
                at_meters: low + slab as f64 * width,
                saved: (whole - before[slab - 1] - sides * after[slab]) * self.count as f64,
            })
            .max_by(|one, two| one.saved.total_cmp(&two.saved))
    }

    pub fn cut(&self, cut: Cut) -> [Self; 2] {
        let is_mirrored = self.is_middle && cut.axis == 0;
        let part = |side: f64| {
            let is_there = |at: &&DVec3| (at[cut.axis] - cut.at_meters) * side >= 0.0;

            Self {
                triangles: beyond(&self.triangles, cut.axis, cut.at_meters, side),
                inside: self.inside.iter().filter(is_there).copied().collect(),
                ..*self
            }
        };
        let (near, far) = (part(-1.0), part(1.0));

        if is_mirrored { [near, Self { is_middle: false, count: 2, ..far }] } else { [near, far] }
    }
}

/// The best cut of each piece, all of them at once.
pub fn best_cuts(pieces: &[Piece]) -> Vec<Option<Cut>> {
    let tries: Vec<(usize, usize)> =
        (0..pieces.len()).flat_map(|piece| (0..3).map(move |axis| (piece, axis))).collect();
    let cuts = at_once(&tries, |(piece, axis)| pieces[*piece].best_across(*axis));

    cuts.chunks(3)
        .map(|axes| axes.iter().flatten().copied().max_by(|one, two| one.saved.total_cmp(&two.saved)))
        .collect()
}
