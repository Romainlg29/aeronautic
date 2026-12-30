//! Ways spread over the directions in which the aircraft can be, on the sides of a cube
//! around the burst: near or far, ahead or beside, few of them miss the grid.
//! `HitMap.ts` of `@aeronautic/damage` is the same, bit for bit.
use crate::HitMap;
use crate::trace::{Hit, Through};
use std::f64::consts::PI;

/// Two steps that fill a square evenly, however many are taken (Roberts's R2).
const SCATTER: [f64; 2] = [0.754_877_666_246_693, 0.569_840_290_998_053];

/// How far off the aircraft is seen from for its areas, in lengths of its grid.
const FAR: f64 = 1e4;

/// Fragments that fly off evenly to all sides.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Burst {
    /// How many, of which most miss
    pub fragments: f64,
    /// How many ways to follow in their place, up to about twice as many. More are
    /// steadier and take longer
    pub rays: usize,
    /// From 0 to 1: another one spreads the ways otherwise
    pub seed: f64,
    /// How far a fragment goes on behind what it hits first, in metres. It counts once for
    /// each part on that way. 0 stops at the first
    pub depth_meters: f64,
}

impl Default for Burst {
    fn default() -> Self {
        Self { fragments: 1000.0, rays: 256, seed: 0.0, depth_meters: 0.0 }
    }
}

/// What is seen of the grid through one side of a cube of 2 around the burst.
#[derive(Clone, Copy, Default)]
struct Side {
    axis: usize,
    sign: f64,
    /// How far the grid goes that way
    farthest: f64,
    least: [f64; 2],
    size: [f64; 2],
}

impl Side {
    fn new(axis: usize, sign: f64, least: [f64; 3], greatest: [f64; 3]) -> Self {
        let (near, farthest) =
            if sign > 0.0 { (least[axis], greatest[axis]) } else { (-greatest[axis], -least[axis]) };

        if farthest <= 0.0 {
            return Self::default();
        }
        let nearest = near.max(farthest * 1e-9);
        let from = |across: usize| {
            let at = least[across];

            (at / if at < 0.0 { nearest } else { farthest }).clamp(-1.0, 1.0)
        };
        let to = |across: usize| {
            let at = greatest[across];

            (at / if at > 0.0 { nearest } else { farthest }).clamp(-1.0, 1.0)
        };
        let across = [(axis + 1) % 3, (axis + 2) % 3];
        let start = across.map(from);

        Self {
            axis,
            sign,
            farthest,
            least: start,
            size: [to(across[0]) - start[0], to(across[1]) - start[1]],
        }
    }

    fn area(&self) -> f64 {
        self.size[0] * self.size[1]
    }

    /// Rows and columns of about `rays` squares.
    fn cells(&self, rays: f64) -> [f64; 2] {
        let columns = (rays * self.size[0] / self.size[1]).sqrt().ceil().clamp(1.0, rays);

        [columns, (rays / columns).ceil()]
    }
}

impl HitMap<'_> {
    /// How many of a burst's fragments reach each part, on average. It is added to
    /// `tally`, which has a number for each part.
    ///
    /// # Panics
    /// When there is no such state, or fewer numbers than parts.
    pub fn burst(&self, state: usize, at: [f64; 3], burst: &Burst, tally: &mut [f64]) {
        let (least, greatest) = self.bounds();
        let least = std::array::from_fn(|axis| least[axis] - at[axis]);
        let greatest = std::array::from_fn(|axis| greatest[axis] - at[axis]);
        let sides: [Side; 6] = std::array::from_fn(|side| {
            Side::new(side / 2, if side % 2 == 0 { 1.0 } else { -1.0 }, least, greatest)
        });
        let area = sides.iter().fold(0.0, |all, side| all + side.area());
        let mut ray = 0.0;

        self.check_state(state);
        assert!(
            tally.len() >= self.parts().len(),
            "a tally of {} for {} parts",
            tally.len(),
            self.parts().len()
        );
        for side in sides {
            if side.area() <= 0.0 {
                continue;
            }
            let [columns, rows] = side.cells((burst.rays.max(1) as f64 * side.area() / area).ceil());
            let share = (burst.fragments * side.area()) / (columns * rows) / (4.0 * PI);

            for square in 0..(columns * rows) as usize {
                let square = square as f64;
                let row = (square / columns).floor();
                let u = (square - row * columns + fraction(burst.seed + ray * SCATTER[0])) / columns;
                let v = (row + fraction(burst.seed + ray * SCATTER[1])) / rows;
                let (u, v) = (side.least[0] + side.size[0] * u, side.least[1] + side.size[1] * v);
                let mut to = at;

                ray += 1.0;
                to[side.axis] += side.farthest * side.sign;
                to[(side.axis + 1) % 3] += side.farthest * u;
                to[(side.axis + 2) % 3] += side.farthest * v;
                if let Some(hit) = self.trace(state, at, to, None) {
                    let square = 1.0 + u * u + v * v;
                    let each = share / (square * square.sqrt());

                    tally[hit.part] += each;
                    if burst.depth_meters > 0.0 {
                        self.go_on(state, (at, to), hit, burst.depth_meters, |part| tally[part] += each);
                    }
                }
            }
        }
    }

    /// Every other part within a depth behind a hit, once each. Each is looked for from the
    /// hit on: going on from the last one could turn back and forth where two parts meet.
    fn go_on(
        &self,
        state: usize,
        (from, to): ([f64; 3], [f64; 3]),
        first: Hit,
        depth_meters: f64,
        mut reach: impl FnMut(usize),
    ) {
        let along: [f64; 3] = std::array::from_fn(|axis| to[axis] - from[axis]);
        let end = (first.fraction + depth_meters / length(along)).min(1.0);
        let end = std::array::from_fn(|axis| from[axis] + along[axis] * end);
        let mut through = Through::default();
        let mut part = first.part;

        loop {
            through.add(part);
            let Some(hit) = self.trace_through(state, first.position, end, &through) else { return };

            part = hit.part;
            reach(part);
        }
    }

    /// How much of each part is seen from far off in a direction, in square metres: the
    /// odds of what a round from there hits. It is added to `tally`.
    ///
    /// # Panics
    /// When there is no such state, or fewer numbers than parts.
    pub fn exposed_square_meters(&self, state: usize, toward: [f64; 3], rays: usize, tally: &mut [f64]) {
        let (least, greatest) = self.bounds();
        let size: [f64; 3] = std::array::from_fn(|axis| greatest[axis] - least[axis]);
        let away = FAR * length(size);
        let scale = away / length(toward);
        let at = std::array::from_fn(|axis| least[axis] + size[axis] * 0.5 + toward[axis] * scale);
        let fragments = 4.0 * PI * away * away;

        self.burst(state, at, &Burst { fragments, rays, ..Burst::default() }, tally);
    }
}

fn length([x, y, z]: [f64; 3]) -> f64 {
    (x * x + y * y + z * z).sqrt()
}

fn fraction(number: f64) -> f64 {
    number - number.floor()
}
