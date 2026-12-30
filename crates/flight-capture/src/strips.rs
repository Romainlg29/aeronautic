//! What is in one strip of an aircraft from above: each stretch with air ahead of it and
//! behind it, and over or under it.
use crate::camber::Camber;
use crate::layers::{Layers, Outside};
use crate::linear::{fit_line, median};
use crate::planform::{Section, Strip};
use crate::view::View;
use glam::DVec3;

/// A gap along the chord shorter than this, of the whole length, is a slot and no gap.
const SLOT: f64 = 0.015;
/// A stretch shorter than this, of the whole length, is a probe or a stray edge.
const LEAST_LENGTH: f64 = 0.012;
/// The most that an edge runs aft for each metre out within a strip.
const STEEPEST: f64 = 6.0;
/// Half of a section's pixels are thicker than this share of its thickest.
const MEDIAN_THICKNESS: f64 = 0.75;
/// A stretch over or under another that is thicker than this for its chord is a pod.
const POD: f64 = 0.2;

/// The aircraft from above, and what is over or under what in it.
#[derive(Clone, Copy)]
pub struct Seen<'a> {
    pub above: &'a View,
    pub deep: Option<(&'a Layers, &'a Outside<'a>)>,
}

/// Something that goes on from column to column at about one height.
struct Chain {
    start: usize,
    end: usize,
    /// Its nearer and its further skin, a column each
    solids: Vec<(usize, [f64; 2])>,
}

impl Chain {
    /// How far a solid is from where it left off, or nothing if it is of another.
    fn apart(&self, column: usize, solid: [f64; 2], slot: usize, reach: f64) -> Option<f64> {
        let (last, [near, far]) = *self.solids.last()?;
        let is_near =
            last < column && column - last <= slot && solid[0] < far + reach && near < solid[1] + reach;

        is_near.then(|| ((near + far) - (solid[0] + solid[1])).abs() / 2.0)
    }

    fn middle(&self, column: usize) -> f64 {
        let next = self.solids.partition_point(|(at, _)| *at < column).min(self.solids.len() - 1);
        let [near, far] = self.solids[next].1;

        (near + far) / 2.0
    }
}

pub fn read_strip(seen: Seen, index: usize, strip: &Strip) -> Vec<Section> {
    let above = seen.above;
    let rows = rows_of(above, strip);

    if let Some(sections) = seen.deep.and_then(|deep| read_layered(above, deep, index, strip, &rows)) {
        return sections;
    }

    let columns = above.frame.columns;
    let is_there = |column: usize| {
        let hit = rows.iter().filter(|(row, _)| above.is_hit(row * columns + column)).count();

        hit * 2 >= rows.len().max(1)
    };
    let slot = (SLOT * columns as f64) as usize;
    let mut stretches: Vec<(usize, usize)> = Vec::new();

    for column in (0..columns).filter(|&column| is_there(column)) {
        match stretches.last_mut() {
            Some((_, end)) if column - *end <= slot => *end = column,
            _ => stretches.push((column, column)),
        }
    }

    stretches
        .into_iter()
        .filter(|(start, end)| (end - start) as f64 > LEAST_LENGTH * columns as f64)
        .map(|stretch| read_section(above, index, strip, &rows, stretch))
        .collect()
}

/// A strip where something is over something else with air between, or nothing if there
/// is none.
fn read_layered(
    above: &View,
    (layers, outside): (&Layers, &Outside),
    index: usize,
    strip: &Strip,
    rows: &[(usize, f64)],
) -> Option<Vec<Section>> {
    let frame = &above.frame;
    let least = LEAST_LENGTH * frame.columns as f64;
    let solids: Vec<Vec<Vec<[f64; 2]>>> = (0..frame.columns)
        .map(|column| {
            let aft = frame.aft(column);

            rows.iter()
                .map(|&(row, _)| {
                    layers.solids(row * frame.columns + column, |height| {
                        outside.is_open_level(DVec3::new(frame.across(row), height, aft))
                    })
                })
                .collect()
        })
        .collect();
    let usual: Vec<Vec<[f64; 2]>> = solids.iter().map(|rows| usual_solids(rows)).collect();

    if usual.iter().filter(|solids| solids.len() > 1).count() as f64 <= least {
        return None;
    }

    let chains = chain(
        &usual,
        (SLOT * frame.columns as f64) as usize,
        SLOT * frame.columns as f64 * frame.cell_meters,
    );
    let mut sections: Vec<Section> = chains
        .iter()
        .filter(|chain| (chain.end - chain.start) as f64 > least)
        .map(|chain| {
            // By itself, as if nothing was over or under it
            let mut alone = View::empty(*frame);

            for column in chain.start..=chain.end {
                let middle = chain.middle(column);

                for (&(row, _), solids) in rows.iter().zip(&solids[column]) {
                    let nearest = solids.iter().min_by(|one, two| {
                        let off = |solid: &[f64; 2]| ((solid[0] + solid[1]) / 2.0 - middle).abs();

                        off(one).total_cmp(&off(two))
                    });

                    if let Some(&[near, far]) = nearest {
                        let pixel = row * frame.columns + column;

                        (alone.near[pixel], alone.far[pixel]) = (near, far);
                    }
                }
            }

            read_section(&alone, index, strip, rows, (chain.start, chain.end))
        })
        .collect();
    let longest = sections.iter().map(Section::chord).fold(0.0, f64::max);

    sections.retain(|section| section.chord() >= longest || section.thickness_meters < POD * section.chord());
    tell_apart(&mut sections);

    Some(sections)
}

/// What most rows of a column have, one over the other.
fn usual_solids(rows: &[Vec<[f64; 2]>]) -> Vec<[f64; 2]> {
    let hit = rows.iter().filter(|solids| !solids.is_empty()).count();

    if hit * 2 < rows.len().max(1) {
        return Vec::new();
    }

    let mut counts: Vec<usize> = rows.iter().map(Vec::len).filter(|&count| count > 0).collect();

    counts.sort_unstable();

    let count = counts[counts.len() / 2];
    let alike: Vec<&Vec<[f64; 2]>> = rows.iter().filter(|solids| solids.len() == count).collect();

    (0..count)
        .map(|place| [0, 1].map(|skin| median(alike.iter().map(|solids| solids[place][skin]).collect())))
        .collect()
}

fn chain(columns: &[Vec<[f64; 2]>], slot: usize, reach: f64) -> Vec<Chain> {
    let mut chains: Vec<Chain> = Vec::new();

    for (column, solids) in columns.iter().enumerate() {
        for &solid in solids {
            let nearest = chains
                .iter_mut()
                .filter_map(|chain| Some((chain.apart(column, solid, slot, reach)?, chain)))
                .min_by(|one, two| one.0.total_cmp(&two.0));

            match nearest {
                Some((_, chain)) => {
                    chain.end = column;
                    chain.solids.push((column, solid));
                }
                None => chains.push(Chain { start: column, end: column, solids: vec![(column, solid)] }),
            }
        }
    }

    chains
}

/// Has each know how far it is from what is over or under it, and what that hides of it.
pub fn tell_apart(sections: &mut [Section]) {
    let all = sections.to_vec();
    let longest = all.iter().max_by(|one, two| one.chord().total_cmp(&two.chord())).copied();

    for (index, section) in sections.iter_mut().enumerate() {
        (section.clear_meters, section.hidden_meters) = (f64::INFINITY, 0.0);

        for other in all.iter().enumerate().filter(|(at, _)| *at != index).map(|(_, other)| other) {
            if section.shared_with(other) > 0.0 {
                let apart = (section.middle_height() - other.middle_height()).abs();

                section.clear_meters = section.clear_meters.min(apart / 2.0);
            }
        }

        if let Some(longest) =
            longest.filter(|longest| longest.leading != section.leading || longest.height != section.height)
        {
            section.hidden_meters = section.shared_with(&longest).max(0.0);
        }
    }
}

/// The rows of pixels in a strip, on both sides, by how far out they are.
fn rows_of(above: &View, strip: &Strip) -> Vec<(usize, f64)> {
    (0..above.frame.rows)
        .map(|row| (row, above.frame.across(row).abs()))
        .filter(|(_, out)| (strip.inner..strip.outer).contains(out))
        .collect()
}

/// One stretch, its edges fitted through where each row of pixels begins and ends.
fn read_section(
    above: &View,
    index: usize,
    strip: &Strip,
    rows: &[(usize, f64)],
    (start, end): (usize, usize),
) -> Section {
    let frame = &above.frame;
    let middle = (start + end) / 2;
    let half = frame.cell_meters / 2.0;
    let slot = (SLOT * frame.columns as f64) as usize;
    let (mut leading, mut trailing, mut height) = (Vec::new(), Vec::new(), Vec::new());
    let mut depths = Vec::new();
    let mut line = Vec::new();

    for &(row, out) in rows {
        let pixel = |column: usize| row * frame.columns + column;
        let walk = |columns: &mut dyn Iterator<Item = usize>| {
            let mut last = middle;

            for column in columns {
                if above.is_hit(pixel(column)) {
                    last = column;
                } else if column.abs_diff(last) > slot {
                    break;
                }
            }

            last
        };
        let first = walk(&mut (0..middle).rev());
        let last = walk(&mut (middle..frame.columns));
        let hit: Vec<usize> = (first..=last).map(pixel).filter(|&at| above.is_hit(at)).collect();

        if hit.is_empty() {
            continue;
        }

        let start = frame.aft(first) - half;
        let chord = frame.aft(last) + half - start;

        line.extend(
            (first..=last)
                .filter(|&column| above.is_hit(pixel(column)))
                .map(|column| ((frame.aft(column) - start) / chord, above.middle(pixel(column)) / chord)),
        );
        leading.push((out, start));
        trailing.push((out, frame.aft(last) + half));
        height.push((out, median(hit.iter().map(|&at| above.middle(at)).collect())));
        depths.push(median(hit.iter().map(|&at| above.thickness(at)).collect()));
    }

    Section {
        strip: index,
        leading: ends(&leading, strip),
        trailing: ends(&trailing, strip),
        height: ends(&height, strip),
        thickness_meters: median(depths) / MEDIAN_THICKNESS,
        camber: Camber::through(&line),
        clear_meters: f64::INFINITY,
        hidden_meters: 0.0,
    }
}

/// A straight line through a strip's rows, at both of its ends.
fn ends(points: &[(f64, f64)], strip: &Strip) -> [f64; 2] {
    let (_, slope) = fit_line(points);
    let slope = slope.clamp(-STEEPEST, STEEPEST);
    let middle = points.iter().map(|point| point.1).sum::<f64>() / points.len().max(1) as f64;

    [middle - slope * strip.width() / 2.0, middle + slope * strip.width() / 2.0]
}
