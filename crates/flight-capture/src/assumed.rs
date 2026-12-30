//! Moving parts for a model that has none to find: elevons on a wing alone, or ailerons
//! and a tailplane or canard that turns whole, and a rudder on the
//! largest fins.
use crate::controls::{Hand, Kind, MovingPart};
use crate::fins::Fins;
use crate::planform::{Planform, longest};
use glam::DVec3;

const THROW_RADIANS: f64 = 25.0 * std::f64::consts::PI / 180.0;
/// Of the chord there, how much moves.
const DEPTH: f64 = 0.25;
/// Of the half span, where an aileron starts, and where it and an elevon end.
const AILERON_FROM: f64 = 0.55;
const OUT_TO: f64 = 0.95;

pub fn parts(planform: &Planform, fins: &[Fins]) -> Vec<MovingPart> {
    let semispan = planform.wing.span_meters / 2.0;
    let mut wing = Vec::new();
    let (mut canards, mut tails) = (Vec::new(), Vec::new());

    for section in planform.sections.iter().filter(|section| section.strip >= planform.root) {
        let strip = planform.strips[section.strip];
        let Some(main) = longest(&planform.sections, section.strip) else { continue };
        // One about over another is a biplane's, and no tail
        let is_wing = section.shared_with(&main) > section.chord() / 2.0;
        let from = |end: usize| {
            let share = if is_wing { 1.0 - DEPTH } else { 0.0 };

            section.leading[end] + (section.trailing[end] - section.leading[end]) * share
        };
        let corner = |out: f64, aft: f64| DVec3::new(out, section.middle_height(), aft);
        let quad = [
            corner(strip.inner, from(0)),
            corner(strip.outer, from(1)),
            corner(strip.outer, section.trailing[1]),
            corner(strip.inner, section.trailing[0]),
        ];

        if is_wing {
            wing.push((strip.middle() / semispan, quad));
        } else if section.middle_leading() < main.middle_leading() {
            canards.push(quad);
        } else {
            tails.push(quad);
        }
    }

    let is_alone = canards.is_empty() && tails.is_empty();
    let trailing: Vec<_> = wing
        .into_iter()
        .filter(|(share, _)| *share < OUT_TO && (is_alone || *share > AILERON_FROM))
        .map(|(_, quad)| quad)
        .collect();
    let mut parts = Vec::new();

    pair(&mut parts, if is_alone { Kind::Elevon } else { Kind::Aileron }, &trailing);
    pair(&mut parts, Kind::Canard, &canards);
    pair(&mut parts, Kind::Stabilator, &tails);

    if let Some(fins) = fins.first() {
        pair(&mut parts, Kind::Rudder, &[rudder(fins)]);
    }

    parts
}

/// The same on both sides.
fn pair(parts: &mut Vec<MovingPart>, kind: Kind, quads: &[[DVec3; 4]]) {
    if quads.is_empty() {
        return;
    }

    for (hand, mirror) in [(Hand::Right, 1.0), (Hand::Left, -1.0)] {
        let triangles = quads
            .iter()
            .map(|quad| quad.map(|corner| DVec3::new(corner.x * mirror, corner.y, corner.z)))
            .flat_map(|[one, two, three, four]| [[one, two, three], [one, three, four]])
            .collect();

        parts.push(MovingPart { kind, hand, throw_radians: THROW_RADIANS, triangles });
    }
}

fn rudder(fins: &Fins) -> [DVec3; 4] {
    [(0.0, 1.0 - DEPTH), (1.0, 1.0 - DEPTH), (1.0, 1.0), (0.0, 1.0)].map(|(up, along)| fins.at(up, along))
}
