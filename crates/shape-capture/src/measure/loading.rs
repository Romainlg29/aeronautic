use aeronautic_shape::{WING_STATIONS, Wing};

/// Horseshoe vortices, both sides together.
const PANELS: usize = 48;

/// A point in the wing's plane: along the chord, then along the span.
type PlanePoint = [f64; 2];

/// The wing's quarter and three-quarter chord at one distance out, folded.
fn chord_points(wing: &Wing, span: f64) -> [f64; 2] {
    let along = (span.abs() / f64::from(wing.semispan_meters)).min(1.0) * (WING_STATIONS - 1) as f64;
    let station = (along as usize).min(WING_STATIONS - 2);
    let share = along - station as f64;
    let read = |values: &[f32; WING_STATIONS]| {
        f64::from(values[station]) * (1.0 - share) + f64::from(values[station + 1]) * share
    };
    let (leading, chord) = (read(&wing.leading_meters), read(&wing.chord_meters));

    [leading + 0.25 * chord, leading + 0.75 * chord]
}

/// The normal velocity a straight vortex of unit strength induces in its plane, by Biot
/// and Savart.
fn segment(point: PlanePoint, start: PlanePoint, end: PlanePoint) -> f64 {
    let from_start = [point[0] - start[0], point[1] - start[1]];
    let from_end = [point[0] - end[0], point[1] - end[1]];
    let cross = from_start[0] * from_end[1] - from_start[1] * from_end[0];

    if cross.abs() < 1e-10 {
        return 0.0;
    }

    let start_meters = from_start[0].hypot(from_start[1]);
    let end_meters = from_end[0].hypot(from_end[1]);
    let along = (0..2)
        .map(|axis| {
            (end[axis] - start[axis]) * (from_start[axis] / start_meters - from_end[axis] / end_meters)
        })
        .sum::<f64>();

    along / cross / (4.0 * std::f64::consts::PI)
}

/// Solves a small dense system by Gaussian elimination, pivoting on rows.
fn solve(mut rows: Vec<Vec<f64>>, mut right: Vec<f64>) -> Vec<f64> {
    let count = right.len();

    for column in 0..count {
        let pivot = (column..count)
            .max_by(|first, other| rows[*first][column].abs().total_cmp(&rows[*other][column].abs()))
            .unwrap_or(column);

        rows.swap(column, pivot);
        right.swap(column, pivot);

        let lead = rows[column].clone();

        for row in column + 1..count {
            let factor = rows[row][column] / lead[column];

            for (value, above) in rows[row].iter_mut().zip(&lead).skip(column) {
                *value -= factor * above;
            }

            right[row] -= factor * right[column];
        }
    }

    for row in (0..count).rev() {
        let known: f64 = (row + 1..count).map(|column| rows[row][column] * right[column]).sum();

        right[row] = (right[row] - known) / rows[row][row];
    }

    right
}

/// Reads between sorted points, held at the ends.
fn interpolate(at: &[f64], values: &[f64], x: f64) -> f64 {
    let next = at.partition_point(|place| *place < x);

    if next == 0 {
        return values[0];
    }
    if next == at.len() {
        return values[next - 1];
    }

    let share = (x - at[next - 1]) / (at[next] - at[next - 1]);

    values[next - 1] + (values[next] - values[next - 1]) * share
}

/// How the lift spreads along the span, over its mean, by Weissinger's lifting line: the
/// same as `latticeLoading` of `@aeronautic/wing-vapor`, which says why.
pub fn lattice_loading(wing: &Wing) -> [f32; WING_STATIONS] {
    let semispan = f64::from(wing.semispan_meters);
    let far = semispan * 1e3;
    let edge = |index: usize| -semispan * (std::f64::consts::PI * index as f64 / PANELS as f64).cos();
    let quarter = |span: f64| [chord_points(wing, span)[0], span];
    let middles: Vec<f64> = (0..PANELS).map(|panel| f64::midpoint(edge(panel), edge(panel + 1))).collect();
    let rows = middles
        .iter()
        .map(|span| {
            let at = [chord_points(wing, *span)[1], *span];

            (0..PANELS)
                .map(|panel| {
                    let (start, end) = (quarter(edge(panel)), quarter(edge(panel + 1)));

                    segment(at, [far, start[1]], start)
                        + segment(at, start, end)
                        + segment(at, end, [far, end[1]])
                })
                .collect()
        })
        .collect();
    let circulation = solve(rows, vec![1.0; PANELS]);
    let mut loading: [f64; WING_STATIONS] = std::array::from_fn(|station| {
        let span = semispan * station as f64 / (WING_STATIONS - 1) as f64;

        f64::midpoint(interpolate(&middles, &circulation, span), interpolate(&middles, &circulation, -span))
    });

    // Nothing at the tip itself
    loading[WING_STATIONS - 1] = 0.0;

    let mean = loading.windows(2).map(|pair| f64::midpoint(pair[0], pair[1])).sum::<f64>()
        / (WING_STATIONS - 1) as f64;

    loading.map(|value| (value / mean).max(0.0) as f32)
}
