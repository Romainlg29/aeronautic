//! What each moving part does: how far the pilot's full pull, roll, pedal or flap turns
//! it, and which part of the lattice that is.
use crate::view::{Frame, Side, Triangle, View};
use glam::DVec3;

/// What a hinge's gap and the slowed air over it take off a control's ideal effect. A
/// surface that turns whole has neither.
const FLAPPED: f64 = 0.8;
/// How much of its throw an elevon has for a pull. The rest is for a roll.
const ELEVON_PITCH: f64 = 0.6;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Kind {
    Elevon,
    Stabilator,
    Aileron,
    Elevator,
    Canard,
    Rudder,
    Flap,
    /// Opens on the side that the nose is to turn to
    DragRudder,
    Airbrake,
    /// Turns the leading edge down
    LeadingEdge,
}

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Hand {
    Left,
    Right,
    Centre,
}

/// A moving part of the model, where it is at rest.
#[derive(Clone, Debug)]
pub struct MovingPart {
    pub kind: Kind,
    pub hand: Hand,
    /// How far it turns either way
    pub throw_radians: f64,
    pub triangles: Vec<Triangle>,
}

/// What the pilot asks for, all the way: how far each turns some part of the aircraft,
/// radians, its lift growing. For a roll, on the right wing; the left one does the
/// opposite.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Turned {
    pub pull: f64,
    pub roll: f64,
    pub yaw: f64,
    pub flaps: f64,
    pub leading: f64,
    /// And how far it is built turned, with the controls at rest
    pub built: f64,
}

impl MovingPart {
    fn turned(&self) -> Turned {
        let throw = self.throw_radians
            * if matches!(self.kind, Kind::Stabilator | Kind::Canard | Kind::LeadingEdge) {
                1.0
            } else {
                FLAPPED
            };
        let none = Turned::default();

        match self.kind {
            Kind::Elevon | Kind::Stabilator => {
                Turned { pull: -throw * ELEVON_PITCH, roll: -throw * (1.0 - ELEVON_PITCH), ..none }
            }
            Kind::Aileron => Turned { roll: -throw, ..none },
            Kind::Elevator => Turned { pull: -throw, ..none },
            Kind::Canard => Turned { pull: throw, ..none },
            Kind::Rudder => Turned { yaw: throw, ..none },
            Kind::Flap => Turned { flaps: throw, ..none },
            Kind::LeadingEdge => Turned { leading: -throw, ..none },
            Kind::DragRudder | Kind::Airbrake => none,
        }
    }

    /// Its own area, square metres. Both of its skins count, so half of all of it.
    pub fn area(&self) -> f64 {
        self.triangles
            .iter()
            .map(|[first, second, third]| (second - first).cross(third - first).length() / 4.0)
            .sum()
    }

    /// How far out its middle is.
    pub fn out(&self) -> f64 {
        let points = self.triangles.iter().flatten();

        points.map(|point| point.x.abs()).sum::<f64>() / (self.triangles.len() * 3).max(1) as f64
    }
}

/// Where the parts are, over the views that the lattice is cut from.
pub struct Panels {
    parts: Vec<(Turned, Hand, View)>,
}

impl Panels {
    pub fn new(parts: &[MovingPart], above: Frame, beside: Frame) -> Self {
        let drawn = parts.iter().map(|part| {
            let frame = if part.kind == Kind::Rudder { beside } else { above };

            (part.turned(), part.hand, View::draw(frame, &part.triangles))
        });

        Self { parts: drawn.collect() }
    }

    /// How far each full control turns the aircraft at some places, which are on its
    /// right side. The left one's parts count as much. What is further than `reach` over or
    /// under them is of another wing.
    pub fn over(&self, side: Side, places: &[DVec3], reach: f64) -> Turned {
        let mut turned = Turned::default();

        for (full, hand, view) in self.parts.iter().filter(|(.., view)| view.frame.side == side) {
            let hit = |mirror: f64| {
                places
                    .iter()
                    .filter(|place| {
                        let across = if side == Side::Above { place.x * mirror } else { place.y };

                        view.frame.pixel(place.z, across).is_some_and(|pixel| {
                            view.is_hit(pixel) && (view.middle(pixel) - place.y).abs() <= reach
                        })
                    })
                    .count() as f64
                    / places.len().max(1) as f64
            };
            // From the side the right fin hides the left, so each has only its own half
            let covered = match (side, hand) {
                (Side::Above, _) => (hit(1.0) + hit(-1.0)) / 2.0,
                (Side::Beside | Side::Ahead, Hand::Centre) => hit(1.0),
                (Side::Beside | Side::Ahead, _) => hit(1.0) / 2.0,
            };

            turned.pull += full.pull * covered;
            turned.roll += full.roll * covered;
            turned.yaw += full.yaw * covered;
            turned.flaps += full.flaps * covered;
            turned.leading += full.leading * covered;
        }

        turned
    }
}
