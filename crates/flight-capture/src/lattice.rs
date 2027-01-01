//! The aircraft as a lattice of flat panels, its right half only: the left one mirrors
//! it. Each holds a vortex across its first quarter, and lets no air through at three
//! quarters.
use crate::camber::Camber;
use crate::controls::{Panels, Turned};
use crate::fins::Fins;
use crate::planform::{Planform, STRIPS, Section};
use crate::view::Side;
use glam::DVec3;

/// Panels along the whole length of the aircraft.
const ALONG: f64 = 26.0;
const LEAST_ALONG: usize = 4;
/// Panels up a fin, and along it.
const FIN_ROWS: usize = 8;
const FIN_COLUMNS: usize = 6;
/// And down through the body that it stands on, which carries its lift on.
const BURIED_ROWS: usize = 3;
/// Less than this under a fin is nothing to carry it on.
const LEAST_BURIED_METERS: f64 = 0.1;
/// Places looked at on a panel, each way, to see which moving part it is.
const LOOKS: usize = 5;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Surface {
    Body,
    Wing,
    Fin,
    /// A fin on the centre line, which is its own mirror image
    CentreFin,
}

/// Panels one behind the other.
#[derive(Clone, Copy, Debug)]
pub struct Row {
    pub surface: Surface,
    /// The strip whose longest stretch it is, or `STRIPS` for what is ahead, behind or
    /// stands up
    pub strip: usize,
    pub first: usize,
    pub count: usize,
    /// The sweep of its leading edge, and where the middle of that is
    pub sweep_radians: f64,
    pub leading: DVec3,
}

#[derive(Clone, Copy, Debug)]
pub struct Panel {
    pub surface: Surface,
    /// The ends of its vortex, from the root out
    pub from: DVec3,
    pub to: DVec3,
    /// Where it lets no air through
    pub control: DVec3,
    /// The way that its lift goes
    pub normal: DVec3,
    pub turned: Turned,
    /// How many times faster the wind across the body is there, squeezed over it
    pub sidewash: f64,
}

impl Panel {
    pub fn vortex_middle(&self) -> DVec3 {
        (self.from + self.to) / 2.0
    }
}

#[derive(Clone, Debug, Default)]
pub struct Lattice {
    pub panels: Vec<Panel>,
    pub rows: Vec<Row>,
}

/// A flat stretch between two chords, each from its leading to its trailing edge.
struct Sheet {
    surface: Surface,
    strip: usize,
    inner: [DVec3; 2],
    outer: [DVec3; 2],
    /// How far from it a moving part may be, up or down
    reach: f64,
    camber: Camber,
}

impl Sheet {
    /// A place on it, by its shares along the chord and out.
    fn at(&self, along: f64, out: f64) -> DVec3 {
        let chord = |[leading, trailing]: [DVec3; 2]| leading.lerp(trailing, along);

        chord(self.inner).lerp(chord(self.outer), out)
    }
}

impl Lattice {
    pub fn cut(planform: &Planform, fins: &[Fins], parts: &Panels) -> Self {
        let mut lattice = Self::default();
        let length = length_of(planform);

        for section in &planform.sections {
            let count = (section.chord() / length * ALONG).round() as usize;

            lattice.lay(&sheet_of(planform, section), count.max(LEAST_ALONG), parts, Side::Above);
        }

        // Those on the centre line go last, for the solver to leave them out
        for fins in fins.iter().filter(|fins| fins.count > 1).chain(fins.iter().filter(|fins| fins.count < 2))
        {
            lattice.stand(fins, planform.height_at(fins.offset_meters), parts);
        }

        lattice
    }

    fn stand(&mut self, fins: &Fins, body_height: f64, parts: &Panels) {
        let first = self.panels.len();
        let depth = (fins.root_meters - body_height) * fins.up;

        for row in 0..FIN_ROWS {
            self.lay(&fin_sheet(fins, row), FIN_COLUMNS, parts, Side::Beside);
        }
        if depth > LEAST_BURIED_METERS {
            self.squeeze(first, fins, depth);

            for row in 0..BURIED_ROWS {
                self.lay(&buried_sheet(fins, depth, row), FIN_COLUMNS, parts, Side::Beside);
            }
        }
    }

    /// Over the top of a round body the wind across it is twice as fast, and falls off with
    /// the square of the distance: a fin there meets more of it.
    fn squeeze(&mut self, first: usize, fins: &Fins, depth: f64) {
        for panel in self.panels[first..].iter_mut().filter(|panel| panel.surface == Surface::CentreFin) {
            let above = (panel.control.y - fins.root_meters) * fins.up;

            panel.sidewash = 1.0 + (depth / (depth + above)).powi(2);
        }
    }

    fn lay(&mut self, sheet: &Sheet, count: usize, parts: &Panels, side: Side) {
        let first = self.panels.len();
        let edge = sheet.outer[0] - sheet.inner[0];

        for index in 0..count {
            let along = |share: f64| (index as f64 + share) / count as f64;
            let (from, to) = (sheet.at(along(0.25), 0.0), sheet.at(along(0.25), 1.0));
            let look = |place: usize| (place as f64 + 0.5) / LOOKS as f64;
            let places: Vec<DVec3> = (0..LOOKS * LOOKS)
                .map(|place| sheet.at(along(look(place / LOOKS)), look(place % LOOKS)))
                .collect();

            self.panels.push(Panel {
                surface: sheet.surface,
                from,
                to,
                control: sheet.at(along(0.75), 0.5),
                normal: DVec3::Z.cross(to - from).normalize(),
                turned: Turned {
                    built: sheet.camber.angle(along(0.75)),
                    ..parts.over(side, &places, sheet.reach)
                },
                sidewash: 1.0,
            });
        }

        self.rows.push(Row {
            surface: sheet.surface,
            strip: sheet.strip,
            first,
            count,
            sweep_radians: edge.z.atan2(edge.x.hypot(edge.y)).abs(),
            leading: sheet.at(0.0, 0.5),
        });
    }
}

fn length_of(planform: &Planform) -> f64 {
    let nose = planform.sections.iter().map(Section::middle_leading).fold(f64::INFINITY, f64::min);
    let tail = planform
        .sections
        .iter()
        .map(|section| section.middle_leading() + section.chord())
        .fold(f64::NEG_INFINITY, f64::max);

    (tail - nose).max(1e-3)
}

fn sheet_of(planform: &Planform, section: &Section) -> Sheet {
    let strip = planform.strips[section.strip];
    let is_body = section.strip < planform.root;
    let chord = |end: usize, out: f64| {
        [section.leading[end], section.trailing[end]].map(|aft| DVec3::new(out, section.height[end], aft))
    };

    Sheet {
        surface: if is_body { Surface::Body } else { Surface::Wing },
        strip: if planform.is_longest(section) { section.strip } else { STRIPS },
        inner: chord(0, strip.inner),
        outer: chord(1, strip.outer),
        reach: section.clear_meters,
        camber: section.camber,
    }
}

/// As long as the root all the way down to the middle of the body.
fn buried_sheet(fins: &Fins, depth: f64, row: usize) -> Sheet {
    let chord = |row: usize| {
        let up = fins.root_meters - fins.up * depth * (1.0 - row as f64 / BURIED_ROWS as f64);

        [fins.leading_meters, fins.leading_meters + fins.root_chord_meters]
            .map(|aft| DVec3::new(fins.offset_meters, up, aft))
    };

    upward(fins, chord(row), chord(row + 1))
}

fn fin_sheet(fins: &Fins, row: usize) -> Sheet {
    let chord = |row: usize| [0.0, 1.0].map(|along| fins.at(row as f64 / FIN_ROWS as f64, along));

    upward(fins, chord(row), chord(row + 1))
}

/// From its lower chord to its higher one, so that a rudder turns every fin alike.
fn upward(fins: &Fins, inner: [DVec3; 2], outer: [DVec3; 2]) -> Sheet {
    let (inner, outer) = if fins.up > 0.0 { (inner, outer) } else { (outer, inner) };

    Sheet {
        surface: if fins.count > 1 { Surface::Fin } else { Surface::CentreFin },
        strip: STRIPS,
        inner,
        outer,
        reach: f64::INFINITY,
        camber: Camber::default(),
    }
}
