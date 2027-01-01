use aeronautic_shape::{WING_STATIONS, Wing};

/// How far along the span the table is smoothed over, as a share of the semispan. A step
/// in the planform would draw a wall of vapour standing on the span.
const SPAN_SMOOTHING: f64 = 0.06;

/// Stations either side a feature must reach past to be the wing's own: an engine's
/// nacelle or a store's pylon is narrower than nine.
pub(super) const POD_STATIONS: usize = 4;

/// A straight line along the span.
#[derive(Clone, Copy, Debug)]
pub(super) struct Line {
    pub at_centre: f64,
    pub slope: f64,
}

impl Line {
    pub(super) fn at(self, span: f64) -> f64 {
        self.at_centre + self.slope * span
    }

    /// Through points that each count for some weight, by least squares.
    pub(super) fn fit(points: impl Iterator<Item = (f64, f64, f64)> + Clone) -> Self {
        let (total, sum_x, sum_y) =
            points.clone().fold((0.0, 0.0, 0.0), |(total, sum_x, sum_y), (x, y, weight)| {
                (total + weight, sum_x + weight * x, sum_y + weight * y)
            });

        if total <= 0.0 {
            return Self { at_centre: 0.0, slope: 0.0 };
        }

        let (mean_x, mean_y) = (sum_x / total, sum_y / total);
        let (covariance, variance) = points.fold((0.0, 0.0), |(covariance, variance), (x, y, weight)| {
            (covariance + weight * (x - mean_x) * (y - mean_y), variance + weight * (x - mean_x).powi(2))
        });
        let slope = if variance > 0.0 { covariance / variance } else { 0.0 };

        Self { at_centre: mean_y - slope * mean_x, slope }
    }
}

/// The middle of some numbers, which it reorders.
pub(super) fn median(values: &mut [f64]) -> f64 {
    if values.is_empty() {
        return 0.0;
    }

    let middle = values.len() / 2;
    let is_odd = values.len() % 2 == 1;
    let (below, upper, _) = values.select_nth_unstable_by(middle, f64::total_cmp);

    if is_odd {
        return *upper;
    }

    let lower = below.iter().copied().fold(f64::NEG_INFINITY, f64::max);

    f64::midpoint(lower, *upper)
}

/// Smooths the wing from its root to its tip: every station becomes that of a straight
/// line fitted round it, so a crank and the tip keep their place.
pub(super) fn smooth_table(wing: &mut Wing, from: usize) {
    let sigma = SPAN_SMOOTHING * (WING_STATIONS - 1) as f64;
    let reach = (3.0 * sigma).ceil() as usize;
    let trailing: [f32; WING_STATIONS] =
        std::array::from_fn(|station| wing.leading_meters[station] + wing.chord_meters[station]);
    let rows = [wing.leading_meters, trailing, wing.mid_meters, wing.thickness];

    for station in from..WING_STATIONS {
        let around = station.saturating_sub(reach).max(from)..=(station + reach).min(WING_STATIONS - 1);
        let [leading, trailing, mid, thickness] = rows.each_ref().map(|row| {
            Line::fit(around.clone().map(|other| {
                let apart = other as f64 - station as f64;

                (apart, f64::from(row[other]), (-apart.powi(2) / (2.0 * sigma * sigma)).exp())
            }))
            .at_centre as f32
        });

        wing.leading_meters[station] = leading;
        wing.chord_meters[station] = (trailing - leading).max(1e-3);
        wing.mid_meters[station] = mid;
        wing.thickness[station] = thickness;
    }
}

/// Shaves off an edge whatever juts out over fewer than `2 * POD_STATIONS + 1` stations:
/// a morphological opening. `outward` is -1 for a leading edge and 1 for a trailing one.
pub(super) fn without_pods(edge: &[Option<f64>], from: usize, outward: f64) -> Vec<Option<f64>> {
    let sweep = |edge: &[Option<f64>], pick: fn(f64, f64) -> f64| -> Vec<Option<f64>> {
        (0..edge.len())
            .map(|station| {
                let seen = edge[station]?;

                if station < from {
                    return Some(seen);
                }

                // Past either end the edge is held, so a strake or a tip is kept
                let around =
                    station as isize - POD_STATIONS as isize..=station as isize + POD_STATIONS as isize;

                around
                    .filter_map(|other| edge[other.clamp(from as isize, edge.len() as isize - 1) as usize])
                    .reduce(pick)
            })
            .collect()
    };
    let turned: Vec<_> = edge.iter().map(|value| value.map(|value| value * outward)).collect();
    let opened = sweep(&sweep(&turned, f64::min), f64::max);

    opened.into_iter().map(|value| value.map(|value| value * outward)).collect()
}
