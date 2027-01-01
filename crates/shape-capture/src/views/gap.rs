//! Where the view from above has one thing over another with open air between, a tail over
//! a wing, and what faces that air. As `airGap.ts` of `@aeronautic/core` finds it.
use super::{AirframeViews, DepthView, Triangle};

/// Less air than this between two things, as a share of the longest side, is a slot in
/// one of them.
const LEAST_GAP: f64 = 0.015;
const LEAST_GAP_PIXELS: f64 = 2.0;

/// The open air at each pixel, from the lower thing's top to the higher one's bottom. NaN
/// where there is none.
#[derive(Clone, Debug)]
pub struct Gap {
    pub bottom: Vec<f32>,
    pub top: Vec<f32>,
}

/// Whether nothing is between a depth and the outside, on either side of it.
fn is_clear(view: &DepthView, pixel: usize, depth: f64) -> bool {
    !(depth >= f64::from(view.near[pixel]) && depth <= f64::from(view.far[pixel]))
}

/// The middle of a pixel, out along the span.
fn span_of(top: &DepthView, out: usize) -> f64 {
    top.origin[1] + (out as f64 + 0.5) * top.cell_meters
}

/// The tallest stretch behind one pixel that can be seen through from a side, or else from
/// ahead, where a duct may be the taller. The three views share their pixels' edges.
fn open_stretch(views: &AirframeViews, across: usize, out: usize, least: f64) -> Option<[f64; 2]> {
    let AirframeViews { front, top, side, .. } = views;
    let pixel = out * top.width + across;
    let aft = top.origin[0] + (across as f64 + 0.5) * top.cell_meters;
    let span = span_of(top, out);
    let (bottom, cell) = (front.origin[0], top.cell_meters);
    let row = |height: f32| ((f64::from(height) - bottom) / cell) as usize;
    let heights = row(top.near[pixel]) + 1..row(top.far[pixel]);
    let tallest = |is_open: &dyn Fn(usize) -> bool| {
        let (mut best, mut best_from, mut count) = (0, 0, 0);

        for up in heights.clone() {
            count = if is_open(up) { count + 1 } else { 0 };

            if count > best {
                (best, best_from) = (count, up + 1 - count);
            }
        }

        (best as f64 * cell >= least - 1e-6)
            .then(|| [best_from, best_from + best].map(|up| bottom + up as f64 * cell))
    };
    let is_open_beside = |up: usize| is_clear(side, up * side.width + across, span);

    tallest(&is_open_beside)
        .or_else(|| tallest(&|up| is_open_beside(up) || is_clear(front, out * front.width + up, aft)))
}

/// A height in the air of each pixel, NaN for none. Only of air that goes on to the
/// outside, out along the span: from ahead a straight duct is open too.
fn dividers(views: &AirframeViews, open: &[Option<[f64; 2]>]) -> Vec<f32> {
    let AirframeViews { top, side, .. } = views;
    let mut heights = vec![f32::NAN; open.len()];
    let middle = (-top.origin[1] / top.cell_meters) as usize;
    let mut follow = |out: usize, outer: Option<usize>| {
        for across in 0..top.width {
            let pixel = out * top.width + across;
            let Some([from, to]) = open[pixel] else { continue };
            let height = f64::midpoint(from, to);
            let up = ((height - side.origin[1]) / side.cell_meters) as usize;
            let goes_on = outer.map(|outer| outer * top.width + across).is_none_or(|beside| {
                is_clear(top, beside, height)
                    || !heights[beside].is_nan()
                        && open[beside].is_some_and(|[from, to]| (from..=to).contains(&height))
            });

            if goes_on || is_clear(side, up * side.width + across, span_of(top, out)) {
                heights[pixel] = height as f32;
            }
        }
    };

    for out in (middle + 1..top.height).rev() {
        follow(out, Some(out + 1).filter(|outer| *outer < top.height));
    }
    for out in 0..=middle.min(top.height - 1) {
        follow(out, out.checked_sub(1));
    }

    heights
}

/// What is nearest to each divider, under it and over it.
struct Split<'views> {
    top: &'views DepthView,
    dividers: Vec<f32>,
    gap: Gap,
}

impl Split<'_> {
    fn write(&mut self, across: f64, up: f64, depth: f64) {
        if across < 0.0 || up < 0.0 || across >= self.top.width as f64 || up >= self.top.height as f64 {
            return;
        }

        let pixel = up as usize * self.top.width + across as usize;
        let (depth, divider) = (depth as f32, self.dividers[pixel]);

        if depth > divider {
            self.gap.top[pixel] = self.gap.top[pixel].min(depth);
        } else if depth <= divider {
            self.gap.bottom[pixel] = self.gap.bottom[pixel].max(depth);
        }
    }

    /// Whether any of a box of pixels is split.
    fn is_near(&self, corners: &[[f64; 3]; 3]) -> bool {
        let range = |axis: usize, size: usize| {
            let of = |pick: fn(f64, f64) -> f64| corners.iter().map(|corner| corner[axis]).reduce(pick);

            of(f64::min).unwrap_or(0.0).max(0.0) as usize
                ..(of(f64::max).unwrap_or(0.0).max(0.0) as usize + 1).min(size)
        };
        let columns = range(0, self.top.width);

        range(1, self.top.height)
            .any(|up| columns.clone().any(|across| !self.dividers[up * self.top.width + across].is_nan()))
    }

    /// Every pixel whose centre is inside, and every one that a side passes through.
    fn draw(&mut self, [first, second, third]: [[f64; 3]; 3]) {
        for [from, to] in [[first, second], [second, third], [third, first]] {
            let steps = (to[0] - from[0]).abs().max((to[1] - from[1]).abs()).ceil() * 2.0;

            for step in 0..=steps as usize {
                let share = if steps > 0.0 { step as f64 / steps } else { 0.0 };
                let [across, up, depth] =
                    std::array::from_fn(|axis| from[axis] + (to[axis] - from[axis]) * share);

                self.write(across, up, depth);
            }
        }

        let area = |from: [f64; 3], to: [f64; 3], at: [f64; 2]| {
            (from[0] - at[0]) * (to[1] - at[1]) - (from[1] - at[1]) * (to[0] - at[0])
        };
        let whole = area(second, third, [first[0], first[1]]);

        if whole.abs() < 1e-12 {
            return;
        }

        let corners = [first, second, third];
        let range = |axis: usize, size: usize| {
            let values = corners.map(|corner| corner[axis]);

            values.into_iter().fold(f64::INFINITY, f64::min).max(0.0) as usize
                ..(values.into_iter().fold(0.0, f64::max).ceil() as usize + 1).min(size)
        };

        for up in range(1, self.top.height) {
            for across in range(0, self.top.width) {
                let at = [across as f64 + 0.5, up as f64 + 0.5];
                let shares = [area(second, third, at), area(third, first, at), area(first, second, at)]
                    .map(|part| part / whole);

                if shares.iter().all(|share| *share >= 0.0) {
                    let depth = shares.iter().zip(&corners).map(|(share, corner)| share * corner[2]).sum();

                    self.write(at[0], at[1], depth);
                }
            }
        }
    }
}

/// The air between things in the view from above, or nothing where nothing is over
/// anything.
pub(super) fn find(views: &AirframeViews, triangles: &[Triangle]) -> Option<Gap> {
    let top = &views.top;
    let longest = (0..3).map(|axis| views.max[axis] - views.min[axis]).fold(0.0, f64::max);
    let least = (LEAST_GAP * longest).max(LEAST_GAP_PIXELS * top.cell_meters);
    let open: Vec<Option<[f64; 2]>> = (0..top.near.len())
        .map(|pixel| {
            let is_deep = f64::from(top.far[pixel] - top.near[pixel]) > least;

            if is_deep { open_stretch(views, pixel % top.width, pixel / top.width, least) } else { None }
        })
        .collect();
    let dividers = dividers(views, &open);

    if dividers.iter().all(|height| height.is_nan()) {
        return None;
    }

    let start = |value: f32| {
        dividers.iter().map(|height| if height.is_nan() { f32::NAN } else { value }).collect::<Vec<_>>()
    };
    let gap = Gap { bottom: start(f32::NEG_INFINITY), top: start(f32::INFINITY) };
    let mut split = Split { top, dividers, gap };

    for triangle in triangles {
        let corners = triangle.map(|corner| {
            let [x, y, z] = corner.map(f64::from);

            [(x - top.origin[0]) / top.cell_meters, (z - top.origin[1]) / top.cell_meters, y]
        });

        if split.is_near(&corners) {
            split.draw(corners);
        }
    }

    Some(split.gap)
}
