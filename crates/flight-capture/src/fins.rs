//! The fins, from the side: whatever is thin across the aircraft, stands out in the air
//! and is not a strut.
use crate::layers::{Layers, Outside};
use crate::linear::{fit_line, median};
use crate::view::Triangle;
use glam::DVec3;

/// A fin rises at least this far over what it stands on.
const LEAST_HEIGHT_METERS: f64 = 0.25;
/// Its chord is at least this share of the length, or it is a strut or an aerial.
const LEAST_CHORD: f64 = 0.02;
/// And at least so many times what it is across. A wheel or a pod is less.
const LEAST_SLIMNESS: f64 = 6.0;
/// It rises at least this share of its chord: a wing's camber and its twist, cut level by
/// level, look like something that rises less.
const LEAST_RISE: f64 = 0.15;
/// No fin is thicker than this share of the length.
const MOST_THICKNESS: f64 = 0.03;
/// Up a fin its chord changes little by little. Where it leaps by this much of itself, or
/// by an edge more swept than any, it has met something else.
const LEAP: f64 = 0.35;
const STEEPEST: f64 = 6.0;
/// How far up that is looked for, and how much of its ends is rounded or faired in.
const LEAP_METERS: f64 = 0.13;
/// What leans out further than this many metres a metre is a tail, and not a fin.
const MOST_LEAN: f64 = 1.75;
/// Further out than this is a pair of fins, and not half of one's thickness.
const PAIR_METERS: f64 = 0.15;
/// Over and under a tailplane that crosses it, this share of the length apart, is one fin.
const CROSSED: f64 = 0.025;
/// More than any aircraft has.
const MOST: usize = 6;

/// What is this near to a fin is of it.
const BESIDE_METERS: f64 = 0.35;

/// A fin, or a pair of them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Fins {
    /// 1 on the centre line, 2 either side of it
    pub count: u32,
    /// 1 where it stands, -1 where it hangs
    pub up: f64,
    /// How far out each is at its root, and how it leans out
    pub offset_meters: f64,
    pub cant_radians: f64,
    pub root_meters: f64,
    pub height_meters: f64,
    pub root_chord_meters: f64,
    pub tip_chord_meters: f64,
    /// How far aft its root's leading edge is
    pub leading_meters: f64,
    pub sweep_radians: f64,
}

impl Fins {
    /// The area of one, square metres.
    pub fn area(&self) -> f64 {
        self.height_meters / self.cant_radians.cos() * (self.root_chord_meters + self.tip_chord_meters) / 2.0
    }

    /// A place on the right one, by its shares of the way to the tip and along the chord.
    pub fn at(&self, share: f64, along: f64) -> DVec3 {
        let height = share * self.height_meters;
        let chord = self.root_chord_meters + (self.tip_chord_meters - self.root_chord_meters) * share;

        DVec3::new(
            self.offset_meters + self.cant_radians.tan() * height,
            self.root_meters + self.up * height,
            self.leading_meters + self.sweep_radians.tan() * height + chord * along,
        )
    }

    /// Whether the middle of another is on it.
    fn covers(&self, other: &Self) -> bool {
        let middle = other.at(0.5, 0.5);
        let share = (middle.y - self.root_meters) * self.up / self.height_meters;
        let [leading, trailing] = [0.0, 1.0].map(|along| self.at(share, along));

        (0.0..1.0).contains(&share)
            && (middle.x - leading.x).abs() < PAIR_METERS
            && (leading.z..trailing.z).contains(&middle.z)
    }

    /// Whether a piece of the model stands where they do, and so is no wing seen from
    /// above: a fin that leans out would look like one.
    pub fn hold(&self, triangle: &Triangle) -> bool {
        let up = triangle.map(|point| (point.y - self.root_meters) * self.up);
        let is_beside = triangle.iter().zip(up).all(|(point, up)| {
            let share = up / self.height_meters;
            let [leading, trailing] = [0.0, 1.0].map(|along| self.at(share, along));

            (point.x.abs() - leading.x).abs() < BESIDE_METERS
                && point.z > leading.z - BESIDE_METERS
                && point.z < trailing.z + BESIDE_METERS
                && up < self.height_meters + LEAP_METERS / 2.0
        });

        // One that starts inside the body is still a fin's if it stands well clear of it
        is_beside && (up.iter().all(|&up| up > 0.0) || up.iter().any(|&up| up > BESIDE_METERS))
    }
}

/// A fin cut at one height.
#[derive(Clone, Copy)]
struct Cut {
    row: usize,
    height: f64,
    leading: f64,
    trailing: f64,
    out: f64,
}

impl Cut {
    fn chord(&self) -> f64 {
        self.trailing - self.leading
    }

    fn overlaps(&self, other: &Self) -> bool {
        self.leading < other.trailing && other.leading < self.trailing
    }
}

/// The side view, and all that says what in it is a fin.
struct Search<'a> {
    beside: &'a Layers,
    outside: &'a Outside<'a>,
    length: f64,
}

impl Search<'_> {
    fn solids(&self, aft: f64, height: f64) -> Vec<[f64; 2]> {
        self.beside.frame.pixel(aft, height).map_or_else(Vec::new, |pixel| {
            self.beside.solids(pixel, |x| self.outside.is_open_upright(DVec3::new(x, height, aft)))
        })
    }

    /// Whether both faces of something thin are out in the air. A duct's wall has one in.
    fn stands_free(&self, [near, far]: [f64; 2], height: f64, aft: f64) -> bool {
        let step = 2.0 * self.beside.frame.cell_meters;

        [near - step, far + step].into_iter().all(|x| {
            let place = DVec3::new(x, height, aft);

            self.outside.is_open_upright(place) || self.outside.is_open_beside(place)
        })
    }

    /// Everything thin at one height, on the right or in the middle.
    fn cuts(&self, row: usize) -> Vec<Cut> {
        let frame = &self.beside.frame;
        let height = frame.across(row);
        let half = frame.cell_meters / 2.0;
        let mut open: Vec<(Cut, Vec<f64>, Vec<f64>)> = Vec::new();

        for column in 0..frame.columns {
            let aft = frame.aft(column);

            for solid in self.solids(aft, height) {
                let (out, across) = ((solid[0] + solid[1]) / 2.0, solid[1] - solid[0]);

                if out < -PAIR_METERS
                    || across > MOST_THICKNESS * self.length
                    || !self.stands_free(solid, height, aft)
                {
                    continue;
                }

                let near = open.iter_mut().find(|(cut, outs, _)| {
                    aft - cut.trailing < 4.0 * frame.cell_meters
                        && outs.last().is_some_and(|last| (last - out).abs() < across.max(half) + half)
                });

                if let Some((cut, outs, acrosses)) = near {
                    cut.trailing = aft + half;
                    outs.push(out);
                    acrosses.push(across);
                } else {
                    let cut = Cut { row, height, leading: aft - half, trailing: aft + half, out };

                    open.push((cut, vec![out], vec![across]));
                }
            }
        }

        open.into_iter()
            .map(|(cut, outs, acrosses)| (Cut { out: median(outs), ..cut }, median(acrosses)))
            .filter(|(cut, across)| cut.chord() > (across * LEAST_SLIMNESS).max(2.5 * half))
            .map(|(cut, _)| cut)
            .collect()
    }

    /// Cuts one over the other that belong together, from the lowest up.
    fn stacks(&self) -> Vec<Vec<Cut>> {
        let frame = &self.beside.frame;
        let crossed = (CROSSED * self.length / frame.cell_meters) as usize;
        let mut stacks: Vec<Vec<Cut>> = Vec::new();

        for cut in (0..frame.rows).flat_map(|row| self.cuts(row)) {
            let apart = |stack: &Vec<Cut>| {
                let last = stack[stack.len() - 1];
                let rows = cut.row - last.row;
                let aside = (last.out - cut.out).abs();
                let is_near = rows > 0
                    && rows <= crossed
                    && last.overlaps(&cut)
                    && aside < (MOST_LEAN * rows as f64 + 1.0) * frame.cell_meters;

                is_near.then_some(aside)
            };
            let nearest = stacks
                .iter_mut()
                .filter_map(|stack| Some((apart(stack)?, stack)))
                .min_by(|one, two| one.0.total_cmp(&two.0));

            match nearest {
                Some((_, stack)) => stack.push(cut),
                None => stacks.push(vec![cut]),
            }
        }

        stacks
    }

    /// Whether something solid goes on beyond one end of a fin.
    fn is_attached(&self, end: Cut, up: f64) -> bool {
        let height = end.height + up * LEAP_METERS;
        let places = [0.25, 0.5, 0.75].map(|share| end.leading + end.chord() * share);

        places
            .iter()
            .filter(|&&aft| {
                self.solids(aft, height).iter().any(|solid| {
                    solid[0] - LEAP_METERS * MOST_LEAN < end.out
                        && end.out < solid[1] + LEAP_METERS * MOST_LEAN
                })
            })
            .count()
            > 1
    }

    /// Straight edges through its cuts.
    fn read(&self, stack: &[Cut], body_height: f64) -> Option<Fins> {
        let cell = self.beside.frame.cell_meters;
        let stride = (LEAP_METERS / cell).ceil() as usize;
        let (lowest, highest) = (stack[0], stack[stack.len() - 1]);

        if highest.height - lowest.height + cell < LEAST_HEIGHT_METERS {
            return None;
        }

        let is_hanging = match (self.is_attached(lowest, -1.0), self.is_attached(highest, 1.0)) {
            (true, true) => (lowest.height + highest.height) / 2.0 < body_height,
            (_, top) => top,
        };
        let up = if is_hanging { -1.0 } else { 1.0 };
        let plain = plain_part(stack, stride);
        let trim = (plain.len() / 10).min(stride);
        let plain = &plain[trim..plain.len() - trim];
        let line = |of: fn(&Cut) -> f64| {
            fit_line(&plain.iter().map(|cut| (cut.height * up, of(cut))).collect::<Vec<_>>())
        };
        let at = |(start, slope): (f64, f64), height: f64| start + slope * height;
        let (leading, trailing, out) =
            (line(|cut| cut.leading), line(|cut| cut.trailing), line(|cut| cut.out));
        let (inner, outer) = if is_hanging { (highest, lowest) } else { (lowest, highest) };
        let (root, tip) = (inner.height * up - cell / 2.0, outer.height * up + cell / 2.0);
        let is_pair = at(out, (root + tip) / 2.0) > PAIR_METERS;
        let chord = |height: f64| (at(trailing, height) - at(leading, height)).max(cell);

        let mean_chord = (chord(root) + chord(tip)) / 2.0;

        if mean_chord < LEAST_CHORD * self.length || tip - root < LEAST_RISE * mean_chord {
            return None;
        }

        Some(Fins {
            count: if is_pair { 2 } else { 1 },
            up,
            offset_meters: if is_pair { at(out, root).max(0.0) } else { 0.0 },
            cant_radians: if is_pair { out.1.atan() } else { 0.0 },
            root_meters: root * up,
            height_meters: tip - root,
            root_chord_meters: chord(root),
            tip_chord_meters: chord(tip),
            leading_meters: at(leading, root),
            sweep_radians: leading.1.atan(),
        })
    }
}

/// The most of a stack whose chord does not leap: without the fairing at its foot, or the
/// pod on its tip.
fn plain_part(stack: &[Cut], stride: usize) -> &[Cut] {
    let has_leapt = |index: usize| {
        let (one, two) = (stack[index - stride].chord(), stack[index].chord());

        (one - two).abs() > (LEAP * one.min(two)).max(STEEPEST * LEAP_METERS)
    };
    let (mut best, mut start) = (0..0, 0);

    for index in 0..=stack.len() {
        if index == stack.len() || (index >= start + stride && has_leapt(index)) {
            if index - start > best.len() {
                best = start..index;
            }
            start = index;
        }
    }

    &stack[best]
}

/// Finds every fin, the largest first. `body_height` is how high the middle of the body is.
pub fn find(beside: &Layers, outside: &Outside, body_height: f64) -> Vec<Fins> {
    let length = beside.frame.columns as f64 * beside.frame.cell_meters;
    let search = Search { beside, outside, length };
    let mut fins: Vec<Fins> =
        search.stacks().iter().filter_map(|stack| search.read(stack, body_height)).collect();

    fins.sort_by(|one, two| two.area().total_cmp(&one.area()));
    // Where a tail crosses one, some of its cuts are read as another
    for index in (1..fins.len()).rev() {
        if fins[..index].iter().any(|larger| larger.covers(&fins[index])) {
            fins.remove(index);
        }
    }
    fins.truncate(MOST);

    fins
}
