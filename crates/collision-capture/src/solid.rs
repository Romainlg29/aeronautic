//! What is inside of an aircraft. A model is only a skin, so that a hull round one side of
//! its body and one round the other would leave out all that is between them.
use aeronautic_flight_capture::{Triangle, at_once};
use glam::DVec3;

/// How many cells there are along the longest side of the aircraft.
const CELLS: f64 = 160.0;
/// And how many times lower than wide one is, as wings are thin.
const FLAT: f64 = 4.0;

/// The first and the last of the skin along each line of a grid.
struct Lines {
    ends: Vec<[f64; 2]>,
    columns: usize,
}

/// Evenly spaced places, the first half a step from `low`.
#[derive(Clone, Copy)]
struct Steps {
    low: f64,
    size: f64,
    count: usize,
}

impl Steps {
    fn new(low: f64, high: f64, size: f64) -> Self {
        Self { low, size, count: ((high - low) / size).ceil().max(1.0) as usize }
    }

    fn at(self, step: usize) -> f64 {
        self.low + (step as f64 + 0.5) * self.size
    }

    /// Those from one place to another.
    fn between(self, from: f64, to: f64) -> std::ops::Range<usize> {
        let step = |at: f64| ((at - self.low) / self.size - 0.5).ceil().max(0.0) as usize;

        step(from).min(self.count)..step(to).min(self.count)
    }
}

impl Lines {
    /// Along one axis, through every place of the two others.
    fn new(triangles: &[Triangle], grid: [Steps; 3], axis: usize) -> Self {
        let [across, up] = [(axis + 1) % 3, (axis + 2) % 3];
        let columns = grid[across].count;
        let mut ends = vec![[f64::INFINITY, f64::NEG_INFINITY]; columns * grid[up].count];

        for triangle in triangles {
            let [a, b, c] = triangle.map(|at| [at[across], at[up], at[axis]]);
            let turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
            let range = |side: usize| {
                let low = a[side].min(b[side]).min(c[side]);

                (low, a[side].max(b[side]).max(c[side]))
            };

            if turn.abs() < 1e-12 {
                continue;
            }

            let ((left, right), (bottom, top)) = (range(0), range(1));

            for row in grid[up].between(bottom, top) {
                for column in grid[across].between(left, right) {
                    let (x, y) = (grid[across].at(column) - a[0], grid[up].at(row) - a[1]);
                    let one = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / turn;
                    let two = (y * (b[0] - a[0]) - x * (b[1] - a[1])) / turn;

                    if one >= 0.0 && two >= 0.0 && one + two <= 1.0 {
                        let depth = a[2] + one * (b[2] - a[2]) + two * (c[2] - a[2]);
                        let ends = &mut ends[row * columns + column];

                        *ends = [ends[0].min(depth), ends[1].max(depth)];
                    }
                }
            }
        }

        Self { ends, columns }
    }

    fn holds(&self, column: usize, row: usize, depth: f64) -> bool {
        let [first, last] = self.ends[row * self.columns + column];

        first < depth && depth < last
    }
}

/// Places all over the inside of an aircraft: those that its skin hides from ahead,
/// behind, above, below and both sides. With `is_even`, only on its right.
pub fn inside(triangles: &[Triangle], is_even: bool) -> Vec<DVec3> {
    let corners = || triangles.iter().flatten();
    let low = corners().copied().fold(DVec3::INFINITY, DVec3::min);
    let high = corners().copied().fold(DVec3::NEG_INFINITY, DVec3::max);
    let size = (high - low).max_element().max(1e-3) / CELLS;
    let grid = [
        Steps::new(if is_even { 0.0 } else { low.x }, high.x, size),
        Steps::new(low.y, high.y, size / FLAT),
        Steps::new(low.z, high.z, size),
    ];
    let lines = at_once(&[0, 1, 2], |axis| Lines::new(triangles, grid, *axis));
    let mut places = Vec::new();

    for x in 0..grid[0].count {
        for z in 0..grid[2].count {
            // Along y, each line is across the two others in the order that follows
            for y in 0..grid[1].count {
                let at = DVec3::new(grid[0].at(x), grid[1].at(y), grid[2].at(z));

                if lines[1].holds(z, x, at.y) && lines[0].holds(y, z, at.x) && lines[2].holds(x, y, at.z) {
                    places.push(at);
                }
            }
        }
    }

    places
}
