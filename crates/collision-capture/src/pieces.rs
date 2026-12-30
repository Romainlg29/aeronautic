//! An aircraft as a few convex pieces: cut where that saves its hulls the most volume,
//! into more than are wanted, and then joined where that costs the least.
use crate::cut::{Cut, Piece, best_cuts, beyond, volume};
use crate::hull::{Hull, Limits, mirror};
use crate::solid::inside;
use aeronautic_flight_capture::{Triangle, at_once};
use glam::DVec3;

/// How many more pieces it is cut into than are wanted.
const OVER: usize = 2;
/// A cut or a joint of less than this share of the first hull is nothing.
const LEAST_SHARE: f64 = 2e-4;
/// What is joined, before the last hull is made of it.
const FINE: Limits = Limits { tolerance_meters: 0.001, most_vertices: 400 };
/// What has no thickness is made this thick, as a physics engine wants a volume.
const THIN_METERS: f64 = 0.01;

/// A piece as it is joined to others: only its hull's corners.
#[derive(Clone)]
struct Part {
    points: Vec<DVec3>,
    volume: f64,
    is_middle: bool,
    count: usize,
}

impl Part {
    fn new(points: &[DVec3], is_middle: bool, count: usize) -> Self {
        let hull = Hull::new(points, FINE);
        let volume = hull.as_ref().map_or(0.0, Hull::volume);

        Self { points: hull.map_or_else(|| points.to_vec(), |hull| hull.vertices), volume, is_middle, count }
    }

    fn with(&self, other: &Self) -> Self {
        let mut points = [self.points.as_slice(), &other.points].concat();
        let is_middle = self.is_middle || other.is_middle;

        // One at the side joins one in the middle from both sides
        for side in [self, other].into_iter().filter(|part| is_middle && !part.is_middle) {
            points.extend(side.points.iter().map(|at| mirror(*at)));
        }

        Self::new(&points, is_middle, if is_middle { 1 } else { self.count })
    }

    fn total(&self) -> f64 {
        self.volume * self.count as f64
    }
}

fn count(parts: &[Part]) -> usize {
    parts.iter().map(|part| part.count).sum()
}

fn cut_up(whole: Piece, most: usize, least: f64) -> Vec<Piece> {
    let mut cuts: Vec<Option<Cut>> = best_cuts(std::slice::from_ref(&whole));
    let mut pieces = vec![whole];

    while pieces.iter().map(|piece| piece.count).sum::<usize>() < most {
        let best = (0..pieces.len())
            .filter_map(|piece| Some((piece, cuts[piece]?)))
            .max_by(|one, two| one.1.saved.total_cmp(&two.1.saved));
        let Some((piece, cut)) = best.filter(|(_, cut)| cut.saved > least) else { break };
        let halves = pieces.swap_remove(piece).cut(cut);

        cuts.swap_remove(piece);
        cuts.extend(best_cuts(&halves));
        pieces.extend(halves);
    }

    pieces
}

fn join(mut parts: Vec<Part>, most: usize, least: f64) -> Vec<Part> {
    // What joining each two costs, kept as only those with the last one change
    let cost = |one: &Part, two: &Part| {
        let joined = one.with(two);
        let cost = joined.total() - one.total() - two.total();

        (cost, joined)
    };
    let pairs: Vec<(usize, usize)> =
        (0..parts.len()).flat_map(|two| (0..two).map(move |one| (one, two))).collect();
    let costs = at_once(&pairs, |(one, two)| cost(&parts[*one], &parts[*two]));
    let mut joints: Vec<(usize, usize, f64, Part)> =
        pairs.into_iter().zip(costs).map(|((one, two), (cost, joined))| (one, two, cost, joined)).collect();
    let mut is_gone = vec![false; parts.len()];

    loop {
        let left: usize = count(&parts) - gone(&parts, &is_gone);
        let Some(best) = (0..joints.len()).min_by(|one, two| joints[*one].2.total_cmp(&joints[*two].2))
        else {
            break;
        };

        if left <= most && joints[best].2 > least {
            break;
        }

        let (one, two, _, joined) = joints.swap_remove(best);

        (is_gone[one], is_gone[two]) = (true, true);
        joints.retain(|(from, to, ..)| ![one, two].contains(from) && ![one, two].contains(to));

        let others: Vec<usize> = (0..parts.len()).filter(|part| !is_gone[*part]).collect();
        let new = parts.len();
        let costs = at_once(&others, |other| cost(&parts[*other], &joined));

        joints.extend(others.into_iter().zip(costs).map(|(other, (cost, part))| (other, new, cost, part)));
        parts.push(joined);
        is_gone.push(false);
    }

    parts.into_iter().zip(is_gone).filter(|(_, is_gone)| !is_gone).map(|(part, _)| part).collect()
}

fn gone(parts: &[Part], is_gone: &[bool]) -> usize {
    parts.iter().zip(is_gone).filter(|(_, is_gone)| **is_gone).map(|(part, _)| part.count).sum()
}

/// What has no thickness, made a little thick.
fn thicken(points: &[DVec3]) -> Vec<DVec3> {
    [DVec3::X, DVec3::Y, DVec3::Z]
        .into_iter()
        .flat_map(|axis| [axis, -axis])
        .flat_map(|way| points.iter().map(move |at| *at + way * THIN_METERS / 2.0))
        .collect()
}

/// A hull of points, as even as they are, and never without a volume.
pub fn even_hull(points: &[DVec3], is_middle: bool, limits: Limits) -> Hull {
    let hull = Hull::new(points, limits).or_else(|| Hull::new(&thicken(points), limits)).unwrap_or_default();

    if !is_middle {
        return hull;
    }

    let halves = [1.0, -1.0].map(|side| {
        let half = hull.vertices.iter().filter(|at| at.x * side >= 0.0);

        half.flat_map(|at| [*at, mirror(*at)]).collect::<Vec<_>>()
    });
    // Nearly the same: the one that leaves less out
    let out = |half: &Option<Hull>| {
        half.as_ref().map_or(f64::INFINITY, |half| {
            hull.vertices.iter().map(|at| half.distance(*at)).fold(0.0, f64::max)
        })
    };
    let exact = Limits { tolerance_meters: 0.0, ..limits };

    halves
        .map(|half| Hull::new(&half, exact))
        .into_iter()
        .min_by(|one, two| out(one).total_cmp(&out(two)))
        .flatten()
        .unwrap_or(hull)
}

/// The convex pieces of an aircraft, or of something on it: `most` of them at most.
pub fn hulls(triangles: &[Triangle], is_even: bool, most: usize, limits: Limits) -> Vec<Hull> {
    if triangles.is_empty() {
        return Vec::new();
    }

    let half = if is_even { beyond(triangles, 0, 0.0, 1.0) } else { triangles.to_vec() };
    let whole = Piece { triangles: half, inside: inside(triangles, is_even), is_middle: is_even, count: 1 };
    let least = volume(&whole.points(), FINE) * LEAST_SHARE;
    let parts = at_once(&cut_up(whole, most * OVER, least), |piece| {
        Part::new(&piece.points(), piece.is_middle, piece.count)
    });

    join(parts, most, least)
        .iter()
        .flat_map(|part| {
            let hull = even_hull(&part.points, part.is_middle, limits);
            let other = (part.count > 1).then(|| hull.mirrored());

            [Some(hull), other]
        })
        .flatten()
        .filter(|hull| !hull.vertices.is_empty())
        .collect()
}
