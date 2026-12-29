//! An aircraft from above, cut into strips from its middle out to its tip, and in each
//! strip every stretch that is there: the body, the wing, a canard, a tailplane.
//!
//! Both sides are read together, as a model is rarely quite the same on both.
use crate::linear::{fit_line, median};
use crate::view::View;
use std::f64::consts::FRAC_PI_2;

/// Strips from the middle to the tip.
pub const STRIPS: usize = 28;
/// A gap along the chord shorter than this, of the whole length, is a slot and no gap.
const SLOT: f64 = 0.015;
/// A stretch shorter than this, of the whole length, is a probe or a stray edge.
const LEAST_LENGTH: f64 = 0.012;
/// The most that an edge runs aft for each metre out within a strip.
const STEEPEST: f64 = 6.0;
/// The part of the half span that is certainly wing: clear of the body, and of whatever
/// the tip carries.
const OUTER: std::ops::Range<f64> = 0.5..0.92;
/// So many times as thick for its chord as the outer wing, a stretch is body.
const BODY_THICKNESS: f64 = 2.5;
/// A leading edge that leaps forward by this many metres a metre is a body's nose.
const BODY_LEAP: f64 = 9.5;
/// Half of a section's pixels are thicker than this share of its thickest.
const MEDIAN_THICKNESS: f64 = 0.75;

#[derive(Clone, Copy, Debug)]
pub struct Strip {
    pub inner: f64,
    pub outer: f64,
}

impl Strip {
    pub fn middle(&self) -> f64 {
        (self.inner + self.outer) / 2.0
    }

    pub fn width(&self) -> f64 {
        self.outer - self.inner
    }
}

/// One stretch of a strip. Its edges and its height are told at the strip's inner and
/// outer ends, metres aft and up.
#[derive(Clone, Copy, Debug)]
pub struct Section {
    pub strip: usize,
    pub leading: [f64; 2],
    pub trailing: [f64; 2],
    pub height: [f64; 2],
    pub thickness_meters: f64,
}

impl Section {
    pub fn chord(&self) -> f64 {
        (self.trailing[0] + self.trailing[1] - self.leading[0] - self.leading[1]) / 2.0
    }

    pub fn middle_leading(&self) -> f64 {
        (self.leading[0] + self.leading[1]) / 2.0
    }

    pub fn middle_height(&self) -> f64 {
        (self.height[0] + self.height[1]) / 2.0
    }
}

/// The straight wing that fits the outer one, carried on through the body: what lift is
/// referred to.
#[derive(Clone, Copy, Debug)]
pub struct Trapezoid {
    pub span_meters: f64,
    pub root_chord_meters: f64,
    pub tip_chord_meters: f64,
    pub sweep_radians: f64,
    /// Of its chord
    pub thickness: f64,
}

impl Trapezoid {
    pub fn area(&self) -> f64 {
        self.span_meters * (self.root_chord_meters + self.tip_chord_meters) / 2.0
    }

    /// The chord that pitching moments are referred to.
    pub fn mean_aerodynamic_chord(&self) -> f64 {
        let taper = self.tip_chord_meters / self.root_chord_meters;

        2.0 / 3.0 * self.root_chord_meters * (1.0 + taper + taper * taper) / (1.0 + taper)
    }

    pub fn aspect_ratio(&self) -> f64 {
        self.span_meters * self.span_meters / self.area()
    }

    /// The sweep of the line through one share of every chord.
    pub fn sweep_at(&self, share: f64) -> f64 {
        let narrowing = (self.root_chord_meters - self.tip_chord_meters) / (self.span_meters / 2.0);

        (self.sweep_radians.tan() - share * narrowing).atan()
    }
}

#[derive(Clone, Debug)]
pub struct Planform {
    pub strips: Vec<Strip>,
    pub sections: Vec<Section>,
    /// The first strip that is wing and not body
    pub root: usize,
    pub wing: Trapezoid,
}

impl Planform {
    /// # Errors
    ///
    /// If there is no wing to be seen.
    pub fn read(above: &View) -> Result<Self, String> {
        let frame = &above.frame;
        let semispan = (0..frame.rows)
            .filter(|&row| (0..frame.columns).any(|column| above.is_hit(row * frame.columns + column)))
            .map(|row| frame.across(row).abs())
            .fold(0.0, f64::max);
        // Closer together towards the tip, where the lift falls away
        let edge = |index: usize| {
            let share = index as f64 / STRIPS as f64;

            semispan * (0.65 * share + 0.35 * (FRAC_PI_2 * share).sin())
        };
        let strips: Vec<Strip> =
            (0..STRIPS).map(|index| Strip { inner: edge(index), outer: edge(index + 1) }).collect();
        let mut sections: Vec<Section> =
            strips.iter().enumerate().flat_map(|(index, strip)| read_strip(above, index, strip)).collect();

        join(&mut sections);

        let chords: Vec<(Strip, Section)> = strips
            .iter()
            .enumerate()
            .filter_map(|(index, strip)| Some((*strip, longest(&sections, index)?)))
            .collect();
        let outer: Vec<(Strip, Section)> = chords
            .iter()
            .filter(|(strip, _)| OUTER.contains(&(strip.middle() / semispan)))
            .copied()
            .collect();

        if outer.len() < 3 {
            return Err("no wing in the model. Check which way it faces (--forward, --up) and that \
                        no --exclude leaves its wings out"
                .into());
        }

        let thickness = median(outer.iter().map(|(_, section)| ratio(section)).collect());
        let wing = fit(&outer, semispan, thickness);
        let root = find_root(&strips, &sections, thickness);

        Ok(Self { strips, sections, root, wing })
    }

    /// How high the upper skin of the wing is, this far out.
    pub fn skin(&self, out: f64) -> f64 {
        let last = self.strips.len() - 1;
        let index = self.strips.iter().position(|strip| out < strip.outer).unwrap_or(last);

        longest(&self.sections, index)
            .map_or(0.0, |section| section.middle_height() + section.thickness_meters / 2.0)
    }

    /// Whether a stretch is its strip's longest: past the body, the wing's.
    pub fn is_longest(&self, section: &Section) -> bool {
        longest(&self.sections, section.strip).is_some_and(|longest| longest.leading == section.leading)
    }

    /// Whether a place so far aft in a strip is on a canard or a tailplane, and not on the
    /// strip's longest stretch.
    pub fn is_apart(&self, strip: usize, aft: f64) -> bool {
        let holds = |section: &&Section| {
            (section.middle_leading()..section.middle_leading() + section.chord()).contains(&aft)
        };

        self.sections
            .iter()
            .filter(|section| section.strip == strip)
            .find(holds)
            .is_some_and(|section| !self.is_longest(section))
    }

    /// How high the longest stretch is so far out.
    pub fn height_at(&self, out: f64) -> f64 {
        self.strips
            .iter()
            .position(|strip| strip.outer > out)
            .and_then(|strip| longest(&self.sections, strip))
            .map_or(0.0, |section| section.middle_height())
    }

    /// The area seen from above, how far aft its middle is, and how long it is on average.
    pub fn plate(&self) -> (f64, f64, f64) {
        let (mut area, mut moment, mut lengths) = (0.0, 0.0, 0.0);

        for section in &self.sections {
            let share = 2.0 * section.chord() * self.strips[section.strip].width();

            area += share;
            moment += share * (section.middle_leading() + section.chord() / 2.0);
            lengths += share * section.chord();
        }

        let whole = area.max(1e-6);

        (area, moment / whole, lengths / whole)
    }
}

fn ratio(section: &Section) -> f64 {
    section.thickness_meters / section.chord().max(1e-3)
}

/// The longest stretch of a strip, which past the body is its wing.
pub fn longest(sections: &[Section], strip: usize) -> Option<Section> {
    sections
        .iter()
        .filter(|section| section.strip == strip)
        .max_by(|one, two| one.chord().total_cmp(&two.chord()))
        .copied()
}

fn fit(outer: &[(Strip, Section)], semispan: f64, thickness: f64) -> Trapezoid {
    let line = |edge: fn(&Section) -> f64| {
        fit_line(&outer.iter().map(|(strip, section)| (strip.middle(), edge(section))).collect::<Vec<_>>())
    };
    let (apex, sweep) = line(Section::middle_leading);
    let (end, trailing_slope) = line(|section| section.middle_leading() + section.chord());
    let root_chord_meters = (end - apex).max(1e-3);

    Trapezoid {
        span_meters: semispan * 2.0,
        root_chord_meters,
        tip_chord_meters: (root_chord_meters + (trailing_slope - sweep) * semispan)
            .max(root_chord_meters * 0.01),
        sweep_radians: sweep.atan(),
        thickness,
    }
}

/// In from the outer wing, until a strip no longer looks like wing.
fn find_root(strips: &[Strip], sections: &[Section], thickness: f64) -> usize {
    let start = strips.iter().position(|strip| OUTER.start * strips[STRIPS - 1].outer < strip.middle());
    let mut outboard: Option<(Strip, Section)> = None;

    for index in (0..=start.unwrap_or(STRIPS - 1)).rev() {
        let Some(section) = longest(sections, index) else { continue };
        let has_leapt = outboard.is_some_and(|(strip, last)| {
            (last.middle_leading() - section.middle_leading()) / (strip.middle() - strips[index].middle())
                > BODY_LEAP
        });

        if has_leapt || ratio(&section) > BODY_THICKNESS * thickness {
            return index + 1;
        }

        outboard = Some((strips[index], section));
    }

    0
}

/// Has each stretch meet its neighbours at one height. Through a step between two the
/// lattice would let air, which a skin does not, and lose a quarter of the lift.
fn join(sections: &mut [Section]) {
    let before = sections.to_vec();
    let neighbour = |section: &Section, strip: Option<usize>| {
        let shared = |other: &Section| {
            let end = |of: &Section| of.middle_leading() + of.chord();

            end(section).min(end(other)) - section.middle_leading().max(other.middle_leading())
        };

        before
            .iter()
            .filter(|other| Some(other.strip) == strip && shared(other) > 0.0)
            .max_by(|one, two| shared(one).total_cmp(&shared(two)))
    };

    for section in sections {
        let inner = neighbour(section, section.strip.checked_sub(1));
        let outer = neighbour(section, Some(section.strip + 1));

        section.height = [
            inner.map_or(section.height[0], |inner| (inner.middle_height() + section.middle_height()) / 2.0),
            outer.map_or(section.height[1], |outer| (outer.middle_height() + section.middle_height()) / 2.0),
        ];
    }
}

/// The rows of pixels in a strip, on both sides, by how far out they are.
fn rows_of(above: &View, strip: &Strip) -> Vec<(usize, f64)> {
    (0..above.frame.rows)
        .map(|row| (row, above.frame.across(row).abs()))
        .filter(|(_, out)| (strip.inner..strip.outer).contains(out))
        .collect()
}

fn read_strip(above: &View, index: usize, strip: &Strip) -> Vec<Section> {
    let columns = above.frame.columns;
    let rows = rows_of(above, strip);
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

        leading.push((out, frame.aft(first) - half));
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
    }
}

/// A straight line through a strip's rows, at both of its ends.
fn ends(points: &[(f64, f64)], strip: &Strip) -> [f64; 2] {
    let (_, slope) = fit_line(points);
    let slope = slope.clamp(-STEEPEST, STEEPEST);
    let middle = points.iter().map(|point| point.1).sum::<f64>() / points.len().max(1) as f64;

    [middle - slope * strip.width() / 2.0, middle + slope * strip.width() / 2.0]
}
