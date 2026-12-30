//! Slower than sound: a vortex lattice, squeezed along the flow as Prandtl and Glauert
//! have it, for all that an aircraft can do at once.
use crate::lattice::{Lattice, Panel, Surface};
use crate::linear::Factored;
use crate::loads::{Linear, Load, Motion};
use crate::spread::Strips;
use aeronautic_flight_data::Lifting;
use glam::DVec3;
use std::f64::consts::PI;

/// No vortex is thinner than this share of the span.
const CORE: f64 = 0.0015;
/// An edge swept further than this makes no more vortex for it: its cosine.
const LEAST_COSINE: f64 = 0.2;

/// What a straight piece of a vortex does to the air at a place.
fn segment(place: DVec3, from: DVec3, to: DVec3, core: f64) -> DVec3 {
    let (first, second) = (place - from, place - to);
    let along = to - from;
    let cross = along.cross(first);
    let square = cross.length_squared();
    let spread = square + core * core * along.length_squared();

    if spread < 1e-18 {
        return DVec3::ZERO;
    }

    let turn = along.dot(first / first.length().max(1e-12) - second / second.length().max(1e-12));

    cross * turn / (4.0 * PI * spread)
}

/// And one that starts somewhere and runs aft for ever.
fn trailing(place: DVec3, from: DVec3, core: f64) -> DVec3 {
    let apart = place - from;
    let cross = DVec3::Z.cross(apart);
    let spread = cross.length_squared() + core * core;

    cross * (1.0 + apart.z / apart.length().max(1e-12)) / (4.0 * PI * spread)
}

fn mirrored(place: DVec3) -> DVec3 {
    DVec3::new(-place.x, place.y, place.z)
}

/// The lattice at one Mach number.
struct Flow<'a> {
    panels: &'a [Panel],
    /// Lengths along the flow are this much longer in the air's own terms
    stretch: f64,
    core: f64,
}

impl Flow<'_> {
    fn stretched(&self, place: DVec3) -> DVec3 {
        DVec3::new(place.x, place.y, place.z * self.stretch)
    }

    /// What one panel's vortex, of strength one, does at a place, and its mirror image
    /// with it: `sign` is 1 where that turns alike and -1 where opposed.
    fn induced_by(&self, panel: &Panel, place: DVec3, sign: f64) -> DVec3 {
        let place = self.stretched(place);
        let (from, to) = (self.stretched(panel.from), self.stretched(panel.to));
        // Up from behind to one end, across, and away again from the other
        let own = |place: DVec3| {
            segment(place, from, to, self.core) + trailing(place, to, self.core)
                - trailing(place, from, self.core)
        };

        if panel.surface == Surface::CentreFin {
            return own(place);
        }

        own(place) + mirrored(own(mirrored(place))) * sign
    }

    /// Solves for the strength of every vortex, for each motion.
    fn solve(&self, motions: &[Motion], centre: DVec3, sign: f64) -> Vec<Vec<f64>> {
        let size = self.panels.len();
        let mut values = Vec::with_capacity(size * size);

        for panel in self.panels {
            for other in self.panels {
                values.push(self.induced_by(other, panel.control, sign).dot(panel.normal));
            }
        }

        let factored = Factored::new(size, values);

        motions
            .iter()
            .map(|&motion| {
                let through = |panel: &Panel| {
                    let faster = match motion {
                        Motion::Beta | Motion::YawRate => panel.sidewash,
                        _ => 1.0,
                    };

                    -motion.air(panel.control - centre).dot(panel.normal) * faster - turned(panel, motion)
                };

                factored.solve(&self.panels.iter().map(through).collect::<Vec<_>>())
            })
            .collect()
    }
}

/// How far a motion turns a panel into the air.
fn turned(panel: &Panel, motion: Motion) -> f64 {
    match motion {
        Motion::Pull => panel.turned.pull,
        Motion::Flaps => panel.turned.flaps,
        Motion::Leading => panel.turned.leading,
        Motion::Built => panel.turned.built,
        Motion::Roll => panel.turned.roll,
        Motion::Yaw => panel.turned.yaw,
        _ => 0.0,
    }
}

/// What air going past one panel pushes it with.
fn push(panel: &Panel, strength: f64, air: DVec3, centre: DVec3) -> Load {
    Load::at(panel.vortex_middle() - centre, air.cross(panel.to - panel.from) * 2.0 * strength)
}

/// Works out all that is linear about an aircraft at one Mach number under one.
///
/// `sharpness` is how sharp its leading edges are, 0 to 1.
pub fn solve(lattice: &Lattice, mach: f64, centre: DVec3, sharpness: f64) -> Linear {
    let span = 2.0 * lattice.panels.iter().map(|panel| panel.to.x).fold(0.0, f64::max);
    let flow = |panels| Flow { panels, stretch: 1.0 / (1.0 - mach * mach).sqrt(), core: CORE * span };
    // One on the centre line feels nothing of what both halves do alike
    let beside: Vec<Panel> =
        lattice.panels.iter().filter(|panel| panel.surface != Surface::CentreFin).copied().collect();
    let alike = flow(&beside);
    let opposed = flow(&lattice.panels);
    let alike_strengths = alike.solve(&Motion::ALIKE, centre, 1.0);
    let opposed_strengths = opposed.solve(&Motion::OPPOSED, centre, -1.0);
    let mut linear = Linear::default();

    for (motion, strengths) in Motion::ALIKE.into_iter().zip(&alike_strengths) {
        let push = |index: usize, panel: &Panel| push(panel, strengths[index], DVec3::Z, centre);

        linear.alone[motion as usize] = sum(&beside, push).both_alike();

        if let Some(lifting) = motion.lifting() {
            linear.spread[lifting] = along_span(lattice, &beside, push);
        }
    }

    let by_alpha = &alike_strengths[0];
    let leaning = |motion: Motion, strengths: &[f64]| -> f64 {
        let lean = |(panel, strength): (&Panel, &f64)| {
            2.0 * push(panel, *strength, DVec3::Z, centre).force.length() * turned(panel, motion).abs()
        };

        beside.iter().zip(strengths).map(lean).sum()
    };

    linear.pull_drag = leaning(Motion::Pull, &alike_strengths[2]);
    linear.flap_drag = leaning(Motion::Flaps, &alike_strengths[3]);

    for (motion, strengths) in Motion::OPPOSED.into_iter().zip(&opposed_strengths) {
        let on_centre = |index: usize| lattice.panels[index].surface == Surface::CentreFin;
        let alone = |index: usize, panel: &Panel| push(panel, strengths[index], DVec3::Z, centre);
        let load = sum(&lattice.panels, |index, panel| {
            alone(index, panel) * if on_centre(index) { 0.5 } else { 1.0 }
        });

        linear.alone[motion as usize] = load.both_opposed();

        // The panels off the centre line come first, so both lists agree on them
        let with_alpha = |index: usize, panel: &Panel| {
            let air = motion.air(panel.vortex_middle() - centre);

            push(panel, by_alpha[index], air, centre) + push(panel, strengths[index], DVec3::Y, centre)
        };

        linear.with_alpha[motion as usize] = sum(&beside, with_alpha).both_opposed();

        if let Some(lifting) = motion.lifting() {
            linear.spread[lifting] = along_span(lattice, &beside, alone);
        }
        if motion == Motion::Beta {
            linear.spread[Lifting::SlipForAlpha] = along_span(lattice, &beside, with_alpha);
        }
    }

    // What lifts a nose that is turned down pulls it forward
    let forward = |strengths: &[f64], motion: Motion| -> f64 {
        let each = |(panel, strength): (&Panel, &f64)| {
            -2.0 * push(panel, *strength, DVec3::Z, centre).force.y * turned(panel, motion)
        };

        beside.iter().zip(strengths).map(each).sum()
    };

    let [.., by_leading, by_built] = &alike_strengths[..] else { unreachable!("one for each motion") };

    linear.leading.thrust_for_alpha = forward(by_alpha, Motion::Leading);
    linear.leading.thrust = forward(by_leading, Motion::Leading);
    linear.built.thrust_for_alpha = forward(by_alpha, Motion::Built);
    linear.built.thrust = forward(by_built, Motion::Built);
    linear.built_on_leading = forward(by_built, Motion::Leading) + forward(by_leading, Motion::Built);
    add_suction(&mut linear, lattice, &alike, by_alpha, centre, sharpness);

    linear
}

fn sum(panels: &[Panel], load: impl Fn(usize, &Panel) -> Load) -> Load {
    panels.iter().enumerate().fold(Load::default(), |total, (index, panel)| total + load(index, panel))
}

/// How much of a load pushes each strip up. One on the centre line is of neither side.
fn along_span(lattice: &Lattice, beside: &[Panel], load: impl Fn(usize, &Panel) -> Load) -> Strips {
    let mut strips = Strips::default();

    for row in &lattice.rows {
        let panels = beside.iter().enumerate().skip(row.first).take(row.count);

        strips[row.strip] += panels.map(|(index, panel)| load(index, panel).force.y).sum::<f64>();
    }

    strips
}

/// How hard the leading edges are sucked forward, a row each. Off a sharp one the flow
/// parts and rolls up into a vortex, and the same suction lifts instead (Polhamus).
fn add_suction(
    linear: &mut Linear,
    lattice: &Lattice,
    flow: &Flow,
    strengths: &[f64],
    centre: DVec3,
    sharpness: f64,
) {
    let mut vortex = Load::default();
    let (mut all, mut eased, mut built, mut square) = (0.0, 0.0, 0.0, 0.0);

    for row in lattice.rows.iter().filter(|row| row.surface == Surface::Wing) {
        let forward: f64 = (row.first..row.first + row.count)
            .map(|index| {
                let panel = &flow.panels[index];
                let middle = panel.vortex_middle();
                let induced: DVec3 = flow
                    .panels
                    .iter()
                    .zip(strengths)
                    .map(|(other, strength)| flow.induced_by(other, middle, 1.0) * *strength)
                    .sum();

                -push(panel, strengths[index], DVec3::Y + induced, centre).force.z
            })
            .sum();
        let forward = forward.max(0.0);
        let up = forward * sharpness / row.sweep_radians.cos().max(LEAST_COSINE);

        let angle = built_angle(&lattice.panels[row.first..row.first + row.count]);

        all += forward;
        eased += forward * eased_by(&lattice.panels[row.first..row.first + row.count]);
        built += forward * angle;
        square += forward * angle * angle;
        linear.spread[Lifting::Vortex][row.strip] += up;
        vortex += Load::at(row.leading - centre, DVec3::Y * up);
        linear.suction += 2.0 * forward * (1.0 - sharpness);
    }

    linear.spread.even_out(Lifting::Vortex);
    linear.vortex = vortex.both_alike();
    linear.leading.eased_radians = if all > 0.0 { eased / all } else { 0.0 };

    if all > 0.0 {
        linear.built.eased_radians = -built / all;
        linear.built_uneven = square / all - (built / all).powi(2);
    }
}

/// How much less of an angle of attack the leading edge of one row feels with its flap
/// down: thin aerofoil theory's A₀ for a nose that is turned.
fn eased_by(row: &[Panel]) -> f64 {
    let turned = row.iter().filter(|panel| panel.turned.leading < 0.0).count();

    if turned == 0 {
        return 0.0;
    }

    let down = -row.iter().map(|panel| panel.turned.leading).sum::<f64>() / turned as f64;
    let share = turned as f64 / row.len() as f64;

    down * (1.0 - 2.0 * share).acos() / PI
}

/// How much more of one it feels by how the wing is built: the same A₀ of any curve, its
/// mean over the angle that a circle round the chord is told by.
fn built_angle(row: &[Panel]) -> f64 {
    let turn = |index: usize| (1.0 - 2.0 * index as f64 / row.len() as f64).acos();

    row.iter()
        .enumerate()
        .map(|(index, panel)| panel.turned.built * (turn(index + 1) - turn(index)))
        .sum::<f64>()
        / PI
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::shapes::{lattice, slab};

    fn lift_and_centre(chords: &[(f64, f64, f64)], area: f64, mach: f64) -> (f64, f64, f64) {
        let (planform, lattice) = lattice(&slab(chords));
        let linear = solve(&lattice, mach, DVec3::ZERO, 1.0);
        let load = linear.of(Motion::Alpha);

        println!(
            "{:?} area {area} panels {} Kv {}",
            planform.wing,
            lattice.panels.len(),
            linear.vortex.force.y / area
        );

        (load.force.y / area, -load.moment.x / load.force.y, linear.vortex.force.y / area)
    }

    /// Warren's twelfth wing, on which every lifting surface method is tried.
    #[test]
    fn lifts_as_warrens_wing_does() {
        let half_span = 2_f64.sqrt() * 5.0;
        let sweep = 53.54_f64.to_radians().tan() * half_span;
        let area = 2.0 * half_span * 5.0;
        let (slope, centre, _) =
            lift_and_centre(&[(0.0, 0.0, 7.5), (half_span, sweep, sweep + 2.5)], area, 0.0);

        println!("{slope} {centre}");
        assert!((slope - 2.743).abs() < 0.06, "{slope}");
        assert!((centre / 5.0 - 3.10 / 2.743).abs() < 0.03, "{centre}");
    }

    /// A round one, whose lift is known exactly.
    #[test]
    fn lifts_as_a_round_wing_does() {
        let chords: Vec<_> = (0..=64)
            .map(|index| {
                let angle = f64::from(index) / 64.0 * PI / 2.0;

                (5.0 * angle.sin(), -5.0 * angle.cos(), 5.0 * angle.cos())
            })
            .collect();
        let (slope, ..) = lift_and_centre(&chords, PI * 25.0, 0.0);

        println!("{slope}");
        assert!((slope - 1.790).abs() < 0.05, "{slope}");
    }

    /// The suction of a sharp delta makes about as much of a vortex at every aspect ratio:
    /// Polhamus's K_v is 3.1 to 3.5.
    #[test]
    fn sheds_the_vortices_that_polhamus_has() {
        for aspect in [1.0, 1.5, 2.0_f64] {
            let half_span = 5.0;
            let chord = 4.0 * half_span / aspect;
            let area = half_span * chord;
            let (slope, _, vortex) =
                lift_and_centre(&[(0.0, 0.0, chord), (half_span, chord, chord + 0.01)], area, 0.0);

            println!("{aspect} {slope} {vortex}");
            assert!((2.9..3.7).contains(&vortex), "aspect ratio {aspect}: {vortex}");
        }
    }
}
