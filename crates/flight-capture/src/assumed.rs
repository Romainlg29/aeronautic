//! Moving parts for a model that has none to find: elevons on a wing alone, or ailerons
//! and a tailplane or canard that turns whole, and a rudder on every fin.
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

pub fn parts(planform: &Planform, fins: Option<&Fins>) -> Vec<MovingPart> {
    let semispan = planform.wing.span_meters / 2.0;
    let mut wing = Vec::new();
    let mut small = Vec::new();
    let mut is_ahead = false;

    for section in planform.sections.iter().filter(|section| section.strip >= planform.root) {
        let strip = planform.strips[section.strip];
        let Some(main) = longest(&planform.sections, section.strip) else { continue };
        let is_wing = main.middle_leading() == section.middle_leading();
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
        } else {
            is_ahead |= section.middle_leading() < main.middle_leading();
            small.push(quad);
        }
    }

    let is_alone = small.is_empty();
    let trailing: Vec<_> = wing
        .into_iter()
        .filter(|(share, _)| *share < OUT_TO && (is_alone || *share > AILERON_FROM))
        .map(|(_, quad)| quad)
        .collect();
    let mut parts = Vec::new();

    pair(&mut parts, if is_alone { Kind::Elevon } else { Kind::Aileron }, &trailing);
    pair(&mut parts, if is_ahead { Kind::Canard } else { Kind::Stabilator }, &small);

    if let Some(fins) = fins {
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
    let corner = |up: f64, along: f64| {
        let height = up * fins.height_meters;
        let long = fins.root_chord_meters + (fins.tip_chord_meters - fins.root_chord_meters) * up;

        DVec3::new(
            fins.offset_meters + fins.cant_radians.tan() * height,
            fins.root_meters + height,
            fins.leading_meters + fins.sweep_radians.tan() * height + long * along,
        )
    };

    [corner(0.0, 1.0 - DEPTH), corner(1.0, 1.0 - DEPTH), corner(1.0, 1.0), corner(0.0, 1.0)]
}
