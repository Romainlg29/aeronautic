//! An aircraft from above, cut into strips from its middle out to its tip, and in each
//! strip every stretch that is there: the body, the wing, a canard, a tailplane.
//!
//! Both sides are read together, as a model is rarely quite the same on both.
use crate::camber::{self, Camber};
use crate::linear::{fit_line, median};
use crate::strips::{Seen, read_strip, tell_apart};
use std::f64::consts::FRAC_PI_2;

/// Strips from the middle to the tip.
pub const STRIPS: usize = 28;
/// The part of the half span that is certainly wing: clear of the body, and of whatever
/// the tip carries.
const OUTER: std::ops::Range<f64> = 0.5..0.92;
/// So many times as thick for its chord as the outer wing, a stretch is body.
const BODY_THICKNESS: f64 = 2.5;
/// What is over or under the wing reaches at least this share of the half span along it.
const LEAST_SPAN: f64 = 0.2;
/// A leading edge that leaps forward by this many metres a metre is a body's nose.
const BODY_LEAP: f64 = 9.5;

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
    /// What angle it stands at, and how it is curved
    pub camber: Camber,
    /// Half as far as what is over or under it, or infinite for nothing
    pub clear_meters: f64,
    /// How much of its chord is behind the strip's longest, seen from above
    pub hidden_meters: f64,
}

impl Section {
    /// How much of its chord another has over or under it, less than zero for a gap.
    pub fn shared_with(&self, other: &Self) -> f64 {
        let end = |of: &Self| of.middle_leading() + of.chord();

        end(self).min(end(other)) - self.middle_leading().max(other.middle_leading())
    }

    pub fn chord(&self) -> f64 {
        (self.trailing[0] + self.trailing[1] - self.leading[0] - self.leading[1]) / 2.0
    }

    /// Its thickness over its chord
    pub fn ratio(&self) -> f64 {
        self.thickness_meters / self.chord().max(1e-3)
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
    pub fn read(seen: Seen) -> Result<Self, String> {
        let above = seen.above;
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
            strips.iter().enumerate().flat_map(|(index, strip)| read_strip(seen, index, strip)).collect();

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

        let thickness = median(outer.iter().map(|(_, section)| section.ratio()).collect());
        let wing = fit(&outer, semispan, thickness);
        let root = find_root(&strips, &sections, thickness);

        drop_strays(&strips, &mut sections, root);
        join(&mut sections);

        let all = sections.clone();

        camber::settle(&mut sections, root, thickness, |section| {
            longest(&all, section.strip).is_some_and(|longest| longest.leading == section.leading)
        });

        Ok(Self { strips, sections, root, wing })
    }

    /// Whether a stretch is its strip's longest: past the body, the wing's.
    pub fn is_longest(&self, section: &Section) -> bool {
        longest(&self.sections, section.strip).is_some_and(|longest| longest.leading == section.leading)
    }

    /// Whether a place so far aft in a strip is on a canard or a tailplane, and not on the
    /// strip's longest stretch.
    pub fn is_apart(&self, strip: usize, aft: f64) -> bool {
        self.holding(strip, aft).first().is_some_and(|section| !self.is_longest(section))
    }

    /// The stretches one over the other so far out and aft, the longest first. None where
    /// there are not two.
    pub fn stacked(&self, out: f64, aft: f64) -> Vec<&Section> {
        let strip = self.strips.iter().position(|strip| strip.outer > out);
        let sections = strip.map_or_else(Vec::new, |strip| self.holding(strip, aft));

        if sections.len() > 1 { sections } else { Vec::new() }
    }

    /// The stretches of a strip that reach a place so far aft, the longest first.
    fn holding(&self, strip: usize, aft: f64) -> Vec<&Section> {
        let mut sections: Vec<&Section> = self
            .sections
            .iter()
            .filter(|section| section.strip == strip)
            .filter(|section| {
                (section.middle_leading()..section.middle_leading() + section.chord()).contains(&aft)
            })
            .collect();

        sections.sort_by(|one, two| two.chord().total_cmp(&one.chord()));

        sections
    }

    /// The angle that the wing is built with so far out and aft, nose up: of what is seen
    /// there from above, or of what so many stretches hide.
    pub fn built_at(&self, out: f64, aft: f64, layer: usize) -> f64 {
        let strip = self.strips.iter().position(|strip| strip.outer > out);

        strip.and_then(|strip| self.holding(strip, aft).get(layer).copied()).map_or(0.0, |section| {
            section.camber.angle((aft - section.middle_leading()) / section.chord().max(1e-3))
        })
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
            let share = 2.0 * (section.chord() - section.hidden_meters) * self.strips[section.strip].width();

            area += share;
            moment += share * (section.middle_leading() + section.chord() / 2.0);
            lengths += share * section.chord();
        }

        let whole = area.max(1e-6);

        (area, moment / whole, lengths / whole)
    }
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

        if has_leapt || section.ratio() > BODY_THICKNESS * thickness {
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
    let neighbour = |section: &Section, strip: Option<usize>| beside(&before, section, strip);

    for section in sections {
        let inner = neighbour(section, section.strip.checked_sub(1));
        let outer = neighbour(section, Some(section.strip + 1));

        section.height = [
            inner.map_or(section.height[0], |inner| (inner.middle_height() + section.middle_height()) / 2.0),
            outer.map_or(section.height[1], |outer| (outer.middle_height() + section.middle_height()) / 2.0),
        ];
    }
}

/// The stretch of another strip that one goes on in: what is over or under that is not it.
fn beside<'a>(sections: &'a [Section], section: &Section, strip: Option<usize>) -> Option<&'a Section> {
    let shared = |other: &Section| section.shared_with(other);
    let near = |other: &Section| shared(other) - (section.middle_height() - other.middle_height()).abs();

    sections
        .iter()
        .filter(|other| Some(other.strip) == strip && shared(other) > 0.0)
        .max_by(|one, two| near(one).total_cmp(&near(two)))
}

fn is_same(one: &Section, two: &Section) -> bool {
    one.strip == two.strip && one.leading == two.leading && one.height == two.height
}

/// Takes out what is over or under a wing and does not reach along it, out from the body: a
/// flap's track, the skins of an engine, or the ramp of an intake.
fn drop_strays(strips: &[Strip], sections: &mut Vec<Section>, root: usize) {
    let all = sections.clone();
    let least = LEAST_SPAN * strips[strips.len() - 1].outer;
    let reach = |section: &Section, step: isize| {
        let mut last = *section;

        while let Some(next) = beside(&all, &last, last.strip.checked_add_signed(step)) {
            // Where it ends the wing may be the nearest, and goes on in the wing
            if !beside(&all, next, Some(last.strip)).is_some_and(|back| is_same(back, &last)) {
                break;
            }

            last = *next;
        }

        strips[last.strip]
    };

    sections.retain(|section| {
        section.clear_meters.is_infinite()
            || longest(&all, section.strip).is_some_and(|longest| longest.leading == section.leading)
            || reach(section, 1).outer - reach(section, -1).inner.max(strips[root].inner) >= least
    });

    for strip in sections.chunk_by_mut(|one, two| one.strip == two.strip) {
        tell_apart(strip);
    }
}
