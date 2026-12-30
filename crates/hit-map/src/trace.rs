//! A walk along a line, brick by brick, and cell by cell in those that have any
//! (Amanatides and Woo's). `traceHitMap.ts` of `@aeronautic/damage` is the same, bit for bit.
use crate::{BRICK_CELLS, HitMap};

/// Slower than this along an axis, in cells over the whole way, is not moving along it.
const STILL: f64 = 1e-9;

/// The first part that something flying straight reaches.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hit {
    /// Its number: `HitMap::part_name` has its name
    pub part: usize,
    /// How far along the way, from 0 to 1
    pub fraction: f64,
    /// In the model's own frame, to about a cell
    pub position: [f64; 3],
}

/// Parts to go through, a bit each: a file has at most 255.
#[derive(Clone, Copy, Default)]
pub(crate) struct Through([u64; 4]);

impl Through {
    #[inline]
    pub fn add(&mut self, part: usize) {
        if let Some(bits) = self.0.get_mut(part / 64) {
            *bits |= 1 << (part % 64);
        }
    }

    #[inline]
    fn has(&self, part: usize) -> bool {
        self.0[part / 64] >> (part % 64) & 1 != 0
    }
}

/// A straight way, in cells from the grid's least corner.
struct Way {
    from: [f64; 3],
    along: [f64; 3],
    inverse: [f64; 3],
    /// Which way it goes on each axis: -1, 0 or 1
    step: [i32; 3],
}

impl Way {
    fn new(from: [f64; 3], to: [f64; 3], map: &HitMap) -> Self {
        let along: [f64; 3] = std::array::from_fn(|axis| (to[axis] - from[axis]) / map.cell);
        let step = along.map(|along| i32::from(along > STILL) - i32::from(along < -STILL));

        Self {
            from: std::array::from_fn(|axis| (from[axis] - map.least[axis]) / map.cell),
            along,
            inverse: along.map(|along| 1.0 / along),
            step,
        }
    }

    /// The part of the way that is inside the grid, or nothing.
    fn inside(&self, size: [usize; 3]) -> Option<(f64, f64)> {
        let (mut enter, mut leave) = (0.0f64, 1.0f64);

        for (axis, bricks) in size.into_iter().enumerate() {
            let end = (bricks * BRICK_CELLS) as f64;
            let from = self.from[axis];

            if self.step[axis] == 0 {
                if !(from >= 0.0 && from < end) {
                    return None;
                }
                continue;
            }
            let (first, last) = (-from * self.inverse[axis], (end - from) * self.inverse[axis]);

            enter = enter.max(first.min(last));
            leave = leave.min(first.max(last));
        }

        (enter <= leave).then_some((enter, leave))
    }

    /// When it leaves a box `side` cells wide, along each axis.
    #[inline]
    fn leaves(&self, at: [i32; 3], side: i32) -> [f64; 3] {
        std::array::from_fn(|axis| self.leaves_along(axis, at[axis], side))
    }

    #[inline]
    fn leaves_along(&self, axis: usize, at: i32, side: i32) -> f64 {
        match self.step[axis] {
            0 => f64::INFINITY,
            step => (f64::from((at + i32::from(step > 0)) * side) - self.from[axis]) * self.inverse[axis],
        }
    }

    /// The cell or the brick it is in at a time, kept in a box: rounding may put a
    /// place on a side of the box out of it. `share` is a cell's of one of them.
    #[inline]
    fn at(&self, time: f64, share: f64, least: [i32; 3], greatest: [i32; 3]) -> [i32; 3] {
        std::array::from_fn(|axis| {
            let place = (self.from[axis] + self.along[axis] * time) * share;

            // A place inside is never below 0, where cutting it is not its floor
            (place as i32).clamp(least[axis], greatest[axis])
        })
    }
}

/// The axis of the least time.
#[inline]
fn first_of([x, y, z]: [f64; 3]) -> usize {
    if x <= y && x <= z {
        0
    } else if y <= z {
        1
    } else {
        2
    }
}

impl HitMap<'_> {
    /// The first part on a straight way, both ends in the model's own frame. With
    /// `beyond`, the first that is another part than that one: what is behind a hit is
    /// the way from its position on, beyond its part.
    ///
    /// # Panics
    /// When there is no such state.
    pub fn trace(&self, state: usize, from: [f64; 3], to: [f64; 3], beyond: Option<usize>) -> Option<Hit> {
        let mut through = Through::default();

        self.check_state(state);
        if let Some(part) = beyond {
            through.add(part);
        }
        self.trace_through(state, from, to, &through)
    }

    /// The first part on a way that is none of those to go through.
    pub(crate) fn trace_through(
        &self,
        state: usize,
        from: [f64; 3],
        to: [f64; 3],
        through: &Through,
    ) -> Option<Hit> {
        if !from.iter().chain(&to).all(|at| at.is_finite()) {
            return None;
        }
        let way = Way::new(from, to, self);
        let (mut time, end) = way.inside(self.size)?;
        let last = self.size.map(|bricks| bricks as i32 - 1);
        let mut at = way.at(time, 1.0 / BRICK_CELLS as f64, [0; 3], last);
        let mut leaves = way.leaves(at, BRICK_CELLS as i32);

        loop {
            if let Some((bits, parts)) = self.brick(state, at.map(|at| at as usize))
                && let Some((part, fraction)) = search(&way, (bits, parts), at, time, through)
            {
                let position = std::array::from_fn(|axis| from[axis] + (to[axis] - from[axis]) * fraction);

                return Some(Hit { part, fraction, position });
            }
            let axis = first_of(leaves);

            time = leaves[axis];
            at[axis] += way.step[axis];
            if time > end || at[axis] < 0 || at[axis] > last[axis] {
                return None;
            }
            leaves[axis] = way.leaves_along(axis, at[axis], BRICK_CELLS as i32);
        }
    }
}

/// The first cell of a brick on the way that is of none of the parts to go through.
#[inline]
fn search(
    way: &Way,
    (bits, parts): (u64, &[u8]),
    brick: [i32; 3],
    mut time: f64,
    through: &Through,
) -> Option<(usize, f64)> {
    let least = brick.map(|at| at * BRICK_CELLS as i32);
    let greatest = least.map(|at| at + BRICK_CELLS as i32 - 1);
    let mut at = way.at(time, 1.0, least, greatest);
    let mut leaves = way.leaves(at, 1);

    loop {
        let bit = 1u64 << ((((at[2] & 3) << 4) | ((at[1] & 3) << 2) | (at[0] & 3)) as u32);

        if bits & bit != 0 {
            let part = usize::from(parts[(bits & (bit - 1)).count_ones() as usize]);

            if !through.has(part) {
                return Some((part, time));
            }
        }
        let axis = first_of(leaves);

        time = leaves[axis];
        at[axis] += way.step[axis];
        if time > 1.0 || at[axis] < least[axis] || at[axis] > greatest[axis] {
            return None;
        }
        leaves[axis] = way.leaves_along(axis, at[axis], 1);
    }
}
