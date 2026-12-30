use super::fitting::median;
use super::layers::layered_runs;
use crate::views::DepthView;

/// A biconvex section's median thickness over its greatest.
pub(super) const MEDIAN_THICKNESS: f64 = 0.75;

/// Pixels deeper than this many times their column's median are something standing on
/// the section, a fin or a store.
const SECTION_DEPTH: f64 = 3.0;

/// Lengths that are told apart, as shares of the aircraft's longest side: clear air
/// between a wing and its tailplane, and the least chord a second surface has.
const CLEAR_AIR: f64 = 1.5 / 128.0;
const LEAST_CHORD: f64 = 3.0 / 128.0;

/// A run along the chord.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Run {
    pub leading: f64,
    pub trailing: f64,
    pub mid: f64,
}

impl Run {
    /// Whether another, a station apart, is of the same surface.
    pub fn is_beside(&self, other: &Self) -> bool {
        other.leading < self.trailing && other.trailing > self.leading
    }

    pub fn chord(&self) -> f64 {
        self.trailing - self.leading
    }
}

/// One station of the aircraft seen from above and below.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Column {
    pub wing: Run,
    pub thickness: f64,
    /// The longest run ahead of it, a canard's section, or else the next longest, a
    /// tailplane's. With both, the canard is the one whose vortices show
    pub second: Option<Run>,
    /// Whether something else is over the wing or under it there
    pub is_layered: bool,
}

/// What is solid behind one pixel, along a chord.
#[derive(Clone, Copy)]
pub(super) struct Pixel {
    pub x: f64,
    pub depth: f64,
    pub mid: f64,
}

/// The pixels of a run, whose edges are its first's and last's.
fn run_of(pixels: &[Pixel], cell_meters: f64) -> Run {
    Run {
        leading: pixels[0].x,
        trailing: pixels[pixels.len() - 1].x + cell_meters,
        mid: median(&mut pixels.iter().map(|pixel| pixel.mid).collect::<Vec<_>>()),
    }
}

fn median_depth(pixels: &[Pixel]) -> f64 {
    median(&mut pixels.iter().map(|pixel| pixel.depth).collect::<Vec<_>>())
}

/// Every unbroken run of a row.
fn plain_runs(top: &DepthView, start: usize, clear: f64) -> Vec<Vec<Pixel>> {
    let pixels = (0..top.width)
        .filter_map(|column| {
            let near = f64::from(top.near[start + column]);
            let far = f64::from(top.far[start + column]);

            (!near.is_nan()).then(|| Pixel {
                x: top.origin[0] + column as f64 * top.cell_meters,
                depth: far - near,
                mid: f64::midpoint(far, near),
            })
        })
        .collect();
    let mut runs: Vec<Vec<Pixel>> = without_fins(pixels)
        .chunk_by(|before, after| after.x - before.x <= clear)
        .map(<[Pixel]>::to_vec)
        .collect();

    runs.sort_by_key(|run| std::cmp::Reverse(run.len()));

    runs
}

/// Only what is about as thin as a section is of it: a fin stands on it.
fn without_fins(mut pixels: Vec<Pixel>) -> Vec<Pixel> {
    if pixels.is_empty() {
        return pixels;
    }

    let most = SECTION_DEPTH * median_depth(&pixels).max(1e-3);

    pixels.retain(|pixel| pixel.depth <= most);

    pixels
}

/// Reads the row of pixels across the chord at one place along the span, signed. Of
/// `is_flat`, what is over the wing is a part of it.
pub(super) fn read_column(top: &DepthView, span: f64, longest: f64, is_flat: bool) -> Option<Column> {
    let row = ((span - top.origin[1]) / top.cell_meters).floor();

    if row < 0.0 || row >= top.height as f64 {
        return None;
    }

    let row = row as usize;
    let clear = (CLEAR_AIR * longest).max(top.cell_meters * 1.5);
    let layered = if is_flat { None } else { layered_runs(top, row, clear, LEAST_CHORD * longest) };
    let is_layered = layered.is_some();
    let runs = match layered {
        Some(runs) => runs.into_iter().map(without_fins).collect(),
        None => plain_runs(top, row * top.width, clear),
    };
    let longest_run = runs.first()?;
    let wing = run_of(longest_run, top.cell_meters);
    let others: Vec<Run> = runs[1..]
        .iter()
        .map(|run| run_of(run, top.cell_meters))
        .filter(|run| run.chord() >= LEAST_CHORD * longest)
        .collect();

    Some(Column {
        wing,
        thickness: median_depth(longest_run) / MEDIAN_THICKNESS,
        second: others.iter().find(|run| run.leading < wing.leading).or(others.first()).copied(),
        is_layered,
    })
}

fn median_run(runs: &[Run]) -> Run {
    let of = |read: fn(&Run) -> f64| median(&mut runs.iter().map(read).collect::<Vec<_>>());

    Run { leading: of(|run| run.leading), trailing: of(|run| run.trailing), mid: of(|run| run.mid) }
}

/// What most of a station's rows say, so that one through a gap or an aerial does not count.
pub(super) fn median_column(columns: &[Column]) -> Option<Column> {
    if columns.is_empty() {
        return None;
    }

    let wings: Vec<_> = columns.iter().map(|column| column.wing).collect();
    let seconds: Vec<_> = columns.iter().filter_map(|column| column.second).collect();

    Some(Column {
        wing: median_run(&wings),
        thickness: median(&mut columns.iter().map(|column| column.thickness).collect::<Vec<_>>()),
        second: (seconds.len() * 2 > columns.len()).then(|| median_run(&seconds)),
        is_layered: columns.iter().any(|column| column.is_layered),
    })
}

fn average_runs(right: Run, left: Run) -> Run {
    Run {
        leading: f64::midpoint(right.leading, left.leading),
        trailing: f64::midpoint(right.trailing, left.trailing),
        mid: f64::midpoint(right.mid, left.mid),
    }
}

/// The two wings' columns at one station, averaged, or whichever there is.
pub(super) fn average_columns(right: Option<Column>, left: Option<Column>) -> Option<Column> {
    let (Some(first), Some(other)) = (right, left) else {
        return right.or(left);
    };

    Some(Column {
        wing: average_runs(first.wing, other.wing),
        thickness: f64::midpoint(first.thickness, other.thickness),
        second: match (first.second, other.second) {
            (Some(first), Some(other)) => Some(average_runs(first, other)),
            (first, other) => first.or(other),
        },
        is_layered: first.is_layered || other.is_layered,
    })
}
