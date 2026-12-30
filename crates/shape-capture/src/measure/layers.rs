//! One chord of the aircraft where something is over something else with air between.
use super::columns::Pixel;
use super::fitting::median;
use crate::views::DepthView;

/// What is over or under a wing and thicker than this for its chord is a pod.
const POD_THICKNESS: f64 = 0.2;
/// Two wings of a biplane whose chords are this close are as long as each other.
const AS_LONG: f64 = 0.95;
/// Pixels past the edge of what is over another where no view sees between them yet.
const BLIND_PIXELS: usize = 4;

/// The part at a pixel that is body, where something is over it or under it with air
/// between: the thicker. NaN where nothing is.
pub(super) fn thickest_at(top: &DepthView, pixel: usize) -> [f64; 2] {
    let [near, far] = [top.near[pixel], top.far[pixel]].map(f64::from);

    match gap_at(top, pixel) {
        Some([bottom, upper]) if bottom - near > far - upper => [near, bottom],
        Some([_, upper]) => [upper, far],
        None => [near, far],
    }
}

fn gap_at(top: &DepthView, pixel: usize) -> Option<[f64; 2]> {
    let gap = top.gap.as_ref()?;

    (!gap.bottom.get(pixel)?.is_nan()).then(|| [gap.bottom[pixel], gap.top[pixel]].map(f64::from))
}

/// What is solid at a pixel, the lowest first. Right at the edge of what is over another
/// each is as thick as a pixel further in.
fn solids_at(top: &DepthView, pixel: usize) -> Vec<[f64; 2]> {
    let [near, far] = [top.near[pixel], top.far[pixel]].map(f64::from);

    if near.is_nan() {
        return Vec::new();
    }

    let beside = (0..=BLIND_PIXELS)
        .flat_map(|apart| [pixel + apart, pixel.saturating_sub(apart)])
        .find_map(|at| Some((at, gap_at(top, at).filter(|gap| near < gap[0] && far > gap[1])?)));

    if let Some((at, [bottom, upper])) = beside {
        let bottom = near + bottom - f64::from(top.near[at]);
        let upper = far + upper - f64::from(top.far[at]);

        if bottom < upper {
            return vec![[near, bottom], [upper, far]];
        }
    }

    vec![[near, far]]
}

/// Adds a solid to what goes on along the chord nearest to its height, or starts another.
fn add_to(chains: &mut Vec<Vec<Pixel>>, solid: Pixel, clear: f64) {
    let nearest = chains
        .iter_mut()
        .filter_map(|chain| {
            let last = chain.last()?;
            let offset = (last.mid - solid.mid).abs();
            let reach = f64::midpoint(last.depth, solid.depth) + clear;
            let is_next = solid.x > last.x && solid.x - last.x <= clear && offset < reach;

            is_next.then_some((offset, chain))
        })
        .min_by(|one, two| one.0.total_cmp(&two.0));

    match nearest {
        Some((_, chain)) => chain.push(solid),
        None => chains.push(vec![solid]),
    }
}

fn median_of(run: &[Pixel], read: fn(&Pixel) -> f64) -> f64 {
    median(&mut run.iter().map(read).collect::<Vec<_>>())
}

/// The runs along the chord, the wing first and then the longest, or nothing where no
/// surface is over the wing or under it.
pub(super) fn layered_runs(top: &DepthView, row: usize, clear: f64, least: f64) -> Option<Vec<Vec<Pixel>>> {
    let start = row * top.width;

    if !(start..start + top.width).any(|pixel| gap_at(top, pixel).is_some()) {
        return None;
    }

    let mut chains = Vec::new();

    for column in 0..top.width {
        let x = top.origin[0] + column as f64 * top.cell_meters;

        for [near, far] in solids_at(top, start + column) {
            add_to(&mut chains, Pixel { x, depth: far - near, mid: f64::midpoint(near, far) }, clear);
        }
    }

    let chord = |run: &[Pixel]| run[run.len() - 1].x - run[0].x + top.cell_meters;

    chains.retain(|chain| chord(chain) >= least);
    chains.sort_by_key(|chain| std::cmp::Reverse(chain.len()));

    // Of two as long as each other the higher, whichever a pixel makes longer
    let longest = chains.first()?.len() as f64;
    let wing = (0..chains.len()).filter(|&run| chains[run].len() as f64 >= AS_LONG * longest).max_by(
        |&one, &two| {
            let height = |run: usize| median_of(&chains[run], |pixel| pixel.mid);

            height(one).total_cmp(&height(two))
        },
    )?;
    let wing = chains.remove(wing);
    let is_over = |run: &[Pixel]| run[0].x <= wing[wing.len() - 1].x && run[run.len() - 1].x >= wing[0].x;
    let is_thin = |run: &[Pixel]| {
        median_of(run, |pixel| pixel.depth) / super::columns::MEDIAN_THICKNESS < POD_THICKNESS * chord(run)
    };

    chains.retain(|run| !is_over(run) || is_thin(run));

    let has_surface = chains.iter().any(|run| is_over(run));

    has_surface.then(|| std::iter::once(wing).chain(chains).collect())
}
