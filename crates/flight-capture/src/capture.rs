//! From an aircraft's triangles to how it flies.
use crate::additions::{self, Change, Drags};
use crate::airflow;
use crate::assumed;
use crate::body::{Body, Inlet, drag_area, wave_drag, wetted_area};
use crate::boom;
use crate::controls::{Hand, Kind, MovingPart, Panels};
use crate::fins::{self, Fins};
use crate::lattice::Lattice;
use crate::layers::{Layers, Outside, air_between};
use crate::linear::smooth_step;
use crate::loads::{Linear, Load, Motion};
use crate::planform::{Planform, Trapezoid};
use crate::polar::{Airframe, Stall};
use crate::strips::Seen;
use crate::subsonic;
use crate::supersonic::{self, Flat};
use crate::view::{Frame, Side, Triangle, View};
use aeronautic_flight_data::{Channel, FlightData, Lifting, Reference};
use glam::DVec3;

/// Closer together where the speed of sound changes everything. The two theories hold up
/// to `SUBSONIC` and from `SUPERSONIC`, and the tables go smoothly from one to the other.
const MACHS: [f64; 16] = [0.0, 0.4, 0.6, 0.7, 0.8, 0.85, 0.9, 0.95, 1.0, 1.05, 1.1, 1.2, 1.4, 1.7, 2.0, 2.5];
const SUBSONIC: f64 = 0.9;
const SUPERSONIC: f64 = 1.2;

/// Angles of attack, degrees: closer together where an aircraft flies.
const ALPHAS: [f64; 45] = [
    -180.0, -150.0, -120.0, -90.0, -75.0, -60.0, -50.0, -40.0, -35.0, -30.0, -25.0, -20.0, -17.5, -15.0,
    -12.5, -10.0, -7.5, -5.0, -2.5, 0.0, 2.5, 5.0, 7.5, 10.0, 12.5, 15.0, 17.5, 20.0, 22.5, 25.0, 27.5, 30.0,
    32.5, 35.0, 37.5, 40.0, 45.0, 50.0, 60.0, 75.0, 90.0, 120.0, 135.0, 150.0, 180.0,
];

/// A body across the wind.
const BODY_CROSSFLOW: f64 = 0.8;
/// A panel square to the wind, over its area.
const PANEL_DRAG: f64 = 1.17;
/// The change that is the landing gear, down.
pub const GEAR: &str = "gear";
/// The drag of a fighter's gear, over its wing's area, where it was not measured.
const GEAR_DRAG: f64 = 0.02;
/// And of its air brakes, where the model has none.
const AIRBRAKE_DRAG: f64 = 0.05;
/// Radii of gyration over half the length that each turn is about, for a jet fighter:
/// nose up, nose left and right wing up (Raymer, Aircraft Design).
const GYRATION: [f64; 3] = [0.38, 0.52, 0.23];

/// What the model does not say.
#[derive(Clone, Copy, Debug)]
pub struct Settings {
    /// In the aircraft's own axes, x right, y up and z aft, from the model's origin
    pub centre_of_mass: DVec3,
    /// How much of its leading edges' suction the wing loses to vortices, 0 to 1. A thin
    /// one's in a tunnel lost half
    pub sharpness: f64,
    /// Raymer's equivalent friction: 0.0035 for a fighter, 0.0026 for an airliner
    pub friction: f64,
    /// Air that its engines swallow
    pub inlet: Inlet,
}

impl Default for Settings {
    fn default() -> Self {
        Self { centre_of_mass: DVec3::ZERO, sharpness: 0.5, friction: 0.0035, inlet: Inlet::default() }
    }
}

/// What a capture found, for whoever wants to look at it.
pub struct Captured {
    pub data: FlightData,
    pub wing: Trapezoid,
    pub body: Body,
    /// The largest first
    pub fins: Vec<Fins>,
    pub has_own_parts: bool,
    /// Where the drag of each change comes from, in their order
    pub drags: Vec<Drags>,
}

/// What both theories need of an aircraft.
struct Aircraft {
    whole: View,
    /// Without its fins
    above: View,
    panels: Panels,
    lattice: Lattice,
    planform: Planform,
    fins: Vec<Fins>,
    settings: Settings,
}

/// Works out how an aircraft flies, from its triangles in its own axes.
///
/// # Errors
///
/// If there is no wing in them.
pub fn capture(
    triangles: &[Triangle],
    own_parts: &[MovingPart],
    changes: &[Change],
    settings: Settings,
) -> Result<Captured, String> {
    let mut whole = View::draw(Frame::round(Side::Above, triangles), triangles);
    let beside = View::draw(Frame::round(Side::Beside, triangles), triangles);
    whole.air = air_between(&Layers::draw(whole.frame, triangles), &beside);

    let ahead = View::draw(Frame::round(Side::Ahead, triangles), triangles);
    let body_height = Planform::read(Seen { above: &whole, deep: None })?.height_at(0.0);
    let outside = Outside { above: &whole, beside: &beside, ahead: &ahead };
    let fins = fins::find(&Layers::draw(beside.frame, triangles), &outside, body_height);
    let lying: Vec<Triangle> =
        triangles.iter().filter(|triangle| !fins.iter().any(|fins| fins.hold(triangle))).copied().collect();
    let above = View::draw(whole.frame, &lying);
    let beside_lying = View::draw(beside.frame, &lying);
    let outside = Outside { above: &above, beside: &beside_lying, ahead: &View::draw(ahead.frame, &lying) };
    let layers = Layers::draw(above.frame, &lying);
    let planform = Planform::read(Seen { above: &above, deep: Some((&layers, &outside)) })?;
    let has_own_parts = own_parts
        .iter()
        .any(|part| !matches!(part.kind, Kind::Airbrake | Kind::DragRudder | Kind::LeadingEdge));
    let assumed = if has_own_parts { Vec::new() } else { assumed::parts(&planform, &fins) };
    let mut parts = [own_parts, &assumed].concat();

    // Hinged along a swept edge, it turns less of the air that comes straight at it
    for part in parts.iter_mut().filter(|part| part.kind == Kind::LeadingEdge) {
        part.throw_radians *= planform.wing.sweep_radians.cos();
    }

    let panels = Panels::new(&parts, above.frame, beside.frame);
    let lattice = Lattice::cut(&planform, &fins, &panels);
    let body = Body::measure(&whole, &beside_lying);
    let wetted = wetted_area(&whole, &beside);
    let wing = planform.wing;
    let centre = settings.centre_of_mass;
    let (plate_square_meters, plate_at, plate_length_meters) = planform.plate();
    let aircraft = Aircraft { whole, above, panels, lattice, planform, fins, settings };
    let linears = aircraft.linears();
    let slow_wave = wave_drag(&aircraft.whole, SUPERSONIC, settings.inlet);
    let slope = linears[0].of(Motion::Alpha).force.y / wing.area();
    let airframe = Airframe {
        stall: Stall::of(&wing, slope, settings.sharpness),
        body,
        plate_square_meters,
        plate_at: DVec3::Z * (plate_at - centre.z),
        plate_length_meters,
        span_meters: wing.span_meters,
        has_tailplane: parts.iter().any(|part| part.kind == Kind::Stabilator),
        drag_rudders: drag_rudders(&parts),
    };
    let mut rows: Vec<[f32; Channel::COUNT]> = Vec::with_capacity(MACHS.len() * ALPHAS.len());

    for (mach, linear) in MACHS.iter().zip(&linears) {
        // Nearer to the speed of sound the theory has it grow without end, and it does not
        let wave =
            if *mach > SUPERSONIC { wave_drag(&aircraft.whole, *mach, settings.inlet) } else { slow_wave };
        let drag = drag_area(wetted, settings.friction, wave, &wing, *mach);

        rows.extend(ALPHAS.map(|alpha| airframe.row(linear, drag, alpha.to_radians())));
    }

    let reference = Reference {
        wetted_area_square_meters: wetted as f32,
        airbrake_drag_square_meters: airbrakes(&parts).unwrap_or(AIRBRAKE_DRAG * wing.area()) as f32,
        stall_radians: airframe.stall.start as f32,
        leading_edge_flap_radians: leading_edge_flaps(own_parts) as f32,
        ..reference(&wing, &body, centre)
    };
    let additions = at_once(changes, |change| {
        additions::measure(change, &aircraft.whole, &MACHS, centre, settings.friction)
    });
    let gear = additions.iter().find(|(addition, _)| addition.name == GEAR);
    let reference = Reference {
        gear_drag_square_meters: gear
            .map_or(reference.gear_drag_square_meters, |(gear, _)| gear.drag_square_meters[0]),
        ..reference
    };
    let boom = boom::measure(&aircraft.whole, settings.inlet, |mach| aircraft.flat().lift(mach));
    let airflow = airflow::measure(&aircraft.planform, &aircraft.fins, own_parts, changes, &aircraft.whole);
    let drags = additions.iter().map(|(_, drags)| *drags).collect();
    let data = FlightData::new(
        reference,
        MACHS.map(|mach| mach as f32).to_vec(),
        ALPHAS.map(|alpha| alpha.to_radians() as f32).to_vec(),
        &rows,
    )
    .with_additions(additions.into_iter().map(|(addition, _)| addition).collect())
    .with_boom(boom)
    .with_airflow(airflow);
    let spread = airframe.spread(&aircraft.planform, &linears, &data);
    let data = data.with_lift_spread(spread);

    Ok(Captured { data, wing, body, fins: aircraft.fins, has_own_parts, drags })
}

fn reference(wing: &Trapezoid, body: &Body, centre: DVec3) -> Reference {
    let [pitch, yaw, roll] = GYRATION.map(|radius| radius * radius / 4.0);
    let (span, length) = (wing.span_meters, body.length_meters);

    Reference {
        wing_area_square_meters: wing.area() as f32,
        span_meters: span as f32,
        chord_meters: wing.mean_aerodynamic_chord() as f32,
        length_meters: length as f32,
        centre_of_mass_meters: centre.as_vec3().to_array(),
        inertia_square_meters: [
            (pitch * length * length) as f32,
            (yaw * ((span + length) / 2.0).powi(2)) as f32,
            (roll * span * span) as f32,
        ],
        gear_drag_square_meters: (GEAR_DRAG * wing.area()) as f32,
        crossflow_square_meters: (BODY_CROSSFLOW * body.side_area_square_meters) as f32,
        crossflow_at_meters: (body.side_area_at_meters - centre.z) as f32,
        ..Reference::default()
    }
}

/// A panel's drag, turned all the way out.
fn panel_drag(part: &MovingPart) -> f64 {
    PANEL_DRAG * part.area() * part.throw_radians.sin()
}

fn airbrakes(parts: &[MovingPart]) -> Option<f64> {
    let drags = parts.iter().filter(|part| part.kind == Kind::Airbrake).map(panel_drag);

    drags.reduce(|sum, drag| sum + drag)
}

/// Does the same with each of a list, on as many threads as there are cores.
pub fn at_once<From: Sync, To: Send>(list: &[From], work: impl Fn(&From) -> To + Sync) -> Vec<To> {
    let cores = std::thread::available_parallelism().map_or(1, usize::from);
    let share = list.len().div_ceil(cores).max(1);

    std::thread::scope(|scope| {
        let work = &work;
        let running: Vec<_> = list
            .chunks(share)
            .map(|each| scope.spawn(move || each.iter().map(work).collect::<Vec<_>>()))
            .collect();

        running.into_iter().flat_map(|each| each.join().expect("one of them failed")).collect()
    })
}

/// How far the leading-edge flaps go down about their own hinge.
fn leading_edge_flaps(parts: &[MovingPart]) -> f64 {
    parts
        .iter()
        .filter(|part| part.kind == Kind::LeadingEdge)
        .map(|part| part.throw_radians)
        .fold(0.0, f64::max)
}

/// Those of one side, all the way open: they drag it back, and the nose with it.
fn drag_rudders(parts: &[MovingPart]) -> Load {
    parts
        .iter()
        .filter(|part| part.kind == Kind::DragRudder && part.hand == Hand::Right)
        .map(|part| Load {
            force: DVec3::Z * panel_drag(part),
            moment: DVec3::NEG_Y * panel_drag(part) * part.out(),
        })
        .fold(Load::default(), |sum, load| sum + load)
}

impl Aircraft {
    /// Everything linear, at each of `MACHS`.
    fn linears(&self) -> Vec<Linear> {
        let solve = |mach: f64| {
            subsonic::solve(&self.lattice, mach, self.settings.centre_of_mass, self.settings.sharpness)
        };
        let slow = solve(SUBSONIC);
        let fast = self.supersonic(&slow, SUPERSONIC);
        let at = |mach: f64| match mach {
            mach if mach < SUBSONIC => solve(mach),
            mach if mach > SUPERSONIC => self.supersonic(&slow, mach),
            _ => slow.blend(&fast, smooth_step(SUBSONIC, SUPERSONIC, mach)),
        };

        std::thread::scope(|scope| {
            let running = MACHS.map(|mach| scope.spawn(move || at(mach)));

            running.map(|each| each.join().expect("a Mach number was not worked out")).to_vec()
        })
    }

    fn flat(&self) -> Flat<'_> {
        Flat { above: &self.above, parts: &self.panels, planform: &self.planform }
    }

    /// Faster than sound, what stands up or goes with the angle of attack changes as much
    /// as what the flat grid has of it.
    fn supersonic(&self, slow: &Linear, mach: f64) -> Linear {
        let mut linear = *slow;
        let wing = &self.planform.wing;
        let centre = self.settings.centre_of_mass;

        for felt in self.flat().solve(mach, centre) {
            linear.alone[felt.motion as usize] = felt.load;

            match felt.motion {
                Motion::Alpha => linear.built.thrust_for_alpha = felt.on_built,
                Motion::Built => linear.built.thrust = felt.on_built,
                _ => {}
            }

            if let Some(lifting) = felt.motion.lifting() {
                linear.spread[lifting] = felt.strips;
            }
        }

        let up = |linear: &Linear, motion: Motion| linear.of(motion).force.y;
        let slopes = [slow, &linear].map(|each| up(each, Motion::Alpha) / wing.area());
        let lift = slopes[1] / slopes[0];
        let areas: f64 = self.fins.iter().map(Fins::area).sum();
        let grown = |fins: &Fins| {
            supersonic::fin_slope(fins, mach) / subsonic_fin_slope(fins, SUBSONIC) * fins.area()
        };
        let fin = if areas > 0.0 { self.fins.iter().map(grown).sum::<f64>() / areas } else { lift };

        for motion in [Motion::Beta, Motion::YawRate, Motion::Yaw] {
            linear.alone[motion as usize] = slow.of(motion) * fin;
        }
        for load in &mut linear.with_alpha {
            *load = *load * lift;
        }
        linear.spread.grow(Lifting::Slip, fin);
        linear.spread.grow(Lifting::SlipForAlpha, lift);

        // Ahead of the cone of its own start an edge has no suction left
        let edge = (mach * mach - 1.0).sqrt() / wing.sweep_radians.tan().max(1e-3);
        let behind_cone = (1.0 - edge * edge).max(0.0).sqrt();
        let [before, after] = slopes
            .map(|slope| (slope - slope * slope / (std::f64::consts::PI * wing.aspect_ratio())).max(0.0));
        let suction = after / before.max(1e-6) * behind_cone;
        let share = |motion: Motion| up(&linear, motion) / up(slow, motion).abs().max(1e-6);
        let (pull, flaps, leading) =
            (share(Motion::Pull).abs(), share(Motion::Flaps).abs(), share(Motion::Leading).abs());

        linear.vortex = slow.vortex * suction;
        linear.suction *= suction;
        linear.pull_drag *= pull;
        linear.flap_drag *= flaps;
        linear.leading.thrust_for_alpha *= lift;
        linear.leading.thrust *= leading;
        linear.built_on_leading *= leading;

        linear
    }
}

/// A fin's lift for each radian, over its area: DATCOM's, with what it stands on for a
/// mirror.
fn subsonic_fin_slope(fins: &Fins, mach: f64) -> f64 {
    let chords = fins.root_chord_meters + fins.tip_chord_meters;
    let aspect = 4.0 * fins.height_meters / chords;
    let taper_run = (fins.root_chord_meters - fins.tip_chord_meters) / fins.height_meters;
    let half_sweep = fins.sweep_radians.tan() - taper_run / 2.0;
    let square = 1.0 - mach * mach;

    2.0 * std::f64::consts::PI * aspect
        / (2.0 + (aspect * aspect * (square + half_sweep * half_sweep) / 0.9025 + 4.0).sqrt())
}
