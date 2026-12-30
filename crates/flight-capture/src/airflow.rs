//! What the wind makes noise on, for the page to hear: the wing's and the fins' edges, the
//! flaps, and what a change puts out in the wind or opens. The sources, and how each is
//! measured, are in `docs/design/flight-capture.md`.
use crate::additions::{Change, Opening, Shown, openings};
use crate::capture::GEAR;
use crate::controls::{Kind, MovingPart};
use crate::fins::Fins;
use crate::planform::Planform;
use crate::view::View;
use aeronautic_flight_data::{Airflow, AirflowPart, AirflowShape};
use glam::DVec3;
use std::f64::consts::FRAC_PI_2;

/// A smaller hole, or a shallower one than the skin's own steps, is a gap and not a bay.
const LEAST_OPENING_SQUARE_METERS: f64 = 0.05;
/// A smaller surface is an aerial or a step in the body.
const LEAST_SURFACE_SQUARE_METERS: f64 = 0.2;
/// Of a wheel, from the ground up: seen from ahead, two wheels are apart there.
const TREAD: f64 = 0.2;
/// Treads nearer to each other than this are of one tyre.
const TREAD_GAP_METERS: f64 = 0.03;
/// Wheels are of one leg while they are within so many diameters.
const LEG_DIAMETERS: f64 = 2.0;

/// What the clean aircraft sounds with, and each change adds.
pub fn measure(
    planform: &Planform,
    fins: &[Fins],
    parts: &[MovingPart],
    changes: &[Change],
    clean: &View,
) -> Airflow {
    let always = surfaces(planform, fins).into_iter().chain(flaps(parts));
    let mut found: Vec<AirflowPart> = always.map(|shape| AirflowPart { shape, with: None }).collect();

    for change in changes {
        let legs = if change.name == GEAR { legs(change, clean) } else { Vec::new() };
        let shapes = legs.into_iter().chain(holes(change, clean));

        found.extend(shapes.map(|shape| AirflowPart { shape, with: Some(change.name.clone()) }));
    }

    Airflow { parts: found }
}

fn surfaces(planform: &Planform, fins: &[Fins]) -> Vec<AirflowShape> {
    let surface = |area: f64, chord: f64, lean: f64| AirflowShape::Surface {
        area_square_meters: area as f32,
        chord_meters: chord as f32,
        lean_radians: lean as f32,
    };
    let wing = &planform.wing;
    // A canard or a tailplane, both sides of it. In from the root the body is in pieces too
    let (area, span) = planform
        .sections
        .iter()
        .filter(|section| section.strip >= planform.root && !planform.is_longest(section))
        .map(|section| (section.chord(), 2.0 * planform.strips[section.strip].width()))
        .fold((0.0, 0.0), |(area, span), (chord, width)| (area + chord * width, span + width));
    let second = (area > LEAST_SURFACE_SQUARE_METERS).then(|| surface(area, area / span, 0.0));
    let upright = fins.iter().map(|fins| {
        let chord = (fins.root_chord_meters + fins.tip_chord_meters) / 2.0;

        surface(fins.area() * f64::from(fins.count), chord, FRAC_PI_2 - fins.cant_radians.abs())
    });

    [surface(wing.area(), wing.area() / wing.span_meters, 0.0)]
        .into_iter()
        .chain(second)
        .chain(upright)
        .collect()
}

/// All of them as one.
fn flaps(parts: &[MovingPart]) -> Option<AirflowShape> {
    let (mut area, mut span, mut turned) = (0.0, 0.0, 0.0);

    for flap in parts.iter().filter(|part| part.kind == Kind::Flap) {
        let outs = flap.triangles.iter().flatten().map(|point| point.x);
        let least = outs.clone().fold(f64::INFINITY, f64::min);

        area += flap.area();
        span += outs.fold(f64::NEG_INFINITY, f64::max) - least;
        turned += flap.area() * flap.throw_radians;
    }

    (area > 0.0 && span > 0.0).then(|| AirflowShape::Flaps {
        area_square_meters: area as f32,
        chord_meters: (area / span) as f32,
        throw_radians: (turned / area) as f32,
    })
}

fn holes(change: &Change, clean: &View) -> Vec<AirflowShape> {
    let Some(left) = &change.left else { return Vec::new() };

    openings(clean, left)
        .into_iter()
        .filter(|opening| opening.area() >= LEAST_OPENING_SQUARE_METERS)
        .map(|Opening { length_meters, width_meters, depth_meters }| AirflowShape::Opening {
            length_meters: length_meters as f32,
            width_meters: width_meters as f32,
            depth_meters: depth_meters as f32,
        })
        .collect()
}

#[derive(Clone, Copy, Debug)]
struct Wheel {
    middle: DVec3,
    diameter: f64,
    /// One behind the other, where a bogie is one piece
    count: f64,
}

impl Wheel {
    /// How far apart two are, seen from above.
    fn from(&self, place: DVec3) -> f64 {
        (self.middle - place).with_y(0.0).length()
    }
}

/// The wheels in one piece: side by side, their treads are apart.
fn wheels_of(shown: &Shown) -> Vec<Wheel> {
    let size = shown.size();
    let (diameter, middle) = (size.y, shown.box_middle());
    let ground = middle.y - diameter / 2.0;
    let mut treads: Vec<f64> = shown
        .points
        .iter()
        .filter(|point| point.y < ground + TREAD * diameter)
        .map(|point| point.x)
        .collect();

    treads.sort_unstable_by(f64::total_cmp);

    treads
        .chunk_by(|one, two| two - one < TREAD_GAP_METERS)
        .map(|tread| Wheel {
            middle: middle.with_x((tread[0] + tread[tread.len() - 1]) / 2.0),
            diameter,
            count: (size.z / diameter).round().max(1.0),
        })
        .collect()
}

/// The legs of a gear, each as its wheels and what holds them.
fn legs(change: &Change, clean: &View) -> Vec<AirflowShape> {
    let (rolling, holding): (Vec<_>, Vec<_>) = change.pieces.iter().partition(|piece| piece.is_wheel());
    let shown = |pieces: Vec<_>| -> Vec<Shown> {
        pieces
            .into_iter()
            .map(|piece| Shown::of(piece, clean))
            .filter(|shown| !shown.points.is_empty() && shown.size().y > 0.0)
            .collect()
    };
    let mut wheels: Vec<Wheel> = shown(rolling).iter().flat_map(wheels_of).collect();
    let holding = shown(holding);

    wheels.sort_by(|one, two| two.diameter.total_cmp(&one.diameter));

    let mut legs: Vec<Vec<Wheel>> = Vec::new();

    for wheel in wheels {
        let leg = legs.iter_mut().find(|leg| leg[0].from(wheel.middle) < LEG_DIAMETERS * leg[0].diameter);

        match leg {
            // The rim is another piece than the tyre round it
            Some(leg) if leg.iter().any(|other| other.from(wheel.middle) < 0.25 * other.diameter) => {}
            Some(leg) => leg.push(wheel),
            None => legs.push(vec![wheel]),
        }
    }

    let nearest = |shown: &Shown| {
        let middle = shown.middle();

        (0..legs.len()).min_by(|&one, &two| legs[one][0].from(middle).total_cmp(&legs[two][0].from(middle)))
    };
    let mut tops = vec![f64::NEG_INFINITY; legs.len()];

    for piece in &holding {
        if let Some(leg) = nearest(piece) {
            tops[leg] = piece.points.iter().map(|point| point.y).fold(tops[leg], f64::max);
        }
    }

    legs.iter()
        .zip(tops)
        .flat_map(|(leg, top)| {
            let Wheel { middle, diameter, .. } = leg[0];
            let count = leg.iter().map(|wheel| wheel.count).sum::<f64>();
            let length = top - middle.y;
            let wheel_meters = diameter as f32;

            [
                Some(AirflowShape::Wheels { count: count as f32, diameter_meters: wheel_meters }),
                (length > 0.0).then_some(AirflowShape::Leg { length_meters: length as f32, wheel_meters }),
            ]
        })
        .flatten()
        .collect()
}
