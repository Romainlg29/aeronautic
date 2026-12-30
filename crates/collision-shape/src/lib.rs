//! What of an aircraft touches the ground and what it runs into, read from the small
//! file that `aeronautic-collision-capture` writes from its 3D model.
//!
//! It has the wheels, the few points of the skin that flat ground can reach, each with
//! the part it is on, and convex hulls for a physics engine. Places are in the aircraft's
//! own axes, x right, y up and z aft, metres from the model's origin.
//!
//! It needs nothing, not even `std`.
//!
//! ```no_run
//! use aeronautic_collision_shape::CollisionShape;
//!
//! # fn main() -> Result<(), Box<dyn std::error::Error>> {
//! let jet = CollisionShape::from_bytes(&std::fs::read("jet.collision")?)?;
//!
//! // Its origin 2 m over a flat runway, and the ground's normal in its own axes
//! if let Some(touch) = jet.clean().touch(2.0, [0.0, 1.0, 0.0]) {
//!     println!("{} is {} m into the ground", touch.point.part, touch.depth_meters);
//! }
//!
//! for hull in &jet.clean().hulls {
//!     // As a physics engine takes them: a convex hull of these points
//!     println!("{} corners", hull.vertices.len());
//! }
//! # Ok(())
//! # }
//! ```
#![no_std]
extern crate alloc;

mod read;
mod write;

use alloc::string::String;
use alloc::vec::Vec;

pub use read::ReadError;

/// Bumped whenever the layout changes, so that an old file is refused and not misread.
pub const VERSION: u32 = 1;
/// What the file is told by, before its version.
const MAGIC: [u8; 4] = *b"ACOL";
/// How finely a hull's corner is told, over the size of its hull.
const STEPS: f32 = 65535.0;
/// The most corners a hull has: its triangles name them by a byte.
pub const MOST_VERTICES: usize = 255;

/// A wheel, or the wheels of a bogie together, as the aircraft stands on it.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Wheel {
    /// The middle of its axles
    pub at_meters: [f32; 3],
    pub radius_meters: f32,
    /// Across all of its tires
    pub width_meters: f32,
    pub tires: u16,
}

/// A place on the skin that flat ground can touch.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Point {
    pub at_meters: [f32; 3],
    /// The model's name for what is there
    pub part: String,
}

/// A convex piece of the aircraft.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Hull {
    pub vertices: Vec<[f32; 3]>,
    /// Three of the vertices each, counterclockwise from outside
    pub triangles: Vec<[u8; 3]>,
}

/// The aircraft clean, or what is on or open besides: its gear, a store, a bay's doors.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct State {
    /// Empty for the clean aircraft
    pub name: String,
    pub points: Vec<Point>,
    pub hulls: Vec<Hull>,
}

/// Where the ground is the deepest in an aircraft.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Touch<'a> {
    pub point: &'a Point,
    pub depth_meters: f32,
}

impl State {
    /// The deepest of its points in the ground, a plane: how high the aircraft's origin is
    /// over it, and its normal in the aircraft's own axes. `None` if none is in it.
    pub fn touch(&self, height_meters: f32, normal: [f32; 3]) -> Option<Touch<'_>> {
        let mut deepest: Option<Touch<'_>> = None;

        for point in &self.points {
            let [x, y, z] = point.at_meters;
            let depth_meters = -(height_meters + normal[0] * x + normal[1] * y + normal[2] * z);

            if depth_meters > deepest.map_or(0.0, |deepest| deepest.depth_meters) {
                deepest = Some(Touch { point, depth_meters });
            }
        }

        deepest
    }
}

/// What of an aircraft touches.
#[derive(Clone, Debug, PartialEq)]
pub struct CollisionShape {
    /// How far its nose comes up on its main wheels until its tail strikes, or `None`
    /// without wheels
    pub tail_strike_radians: Option<f32>,
    /// How far it banks on one main wheel until something else strikes
    pub wing_strike_radians: Option<f32>,
    pub wheels: Vec<Wheel>,
    /// The clean aircraft first
    states: Vec<State>,
}

impl CollisionShape {
    /// Puts one together, for a file.
    ///
    /// # Panics
    ///
    /// If a hull has more corners than `MOST_VERTICES`.
    pub fn new(clean: State, additions: Vec<State>, wheels: Vec<Wheel>) -> Self {
        let mut states = alloc::vec![State { name: String::new(), ..clean }];

        states.extend(additions);
        assert!(
            states.iter().flat_map(|state| &state.hulls).all(|hull| hull.vertices.len() <= MOST_VERTICES),
            "a hull has at most {MOST_VERTICES} corners"
        );

        Self { tail_strike_radians: None, wing_strike_radians: None, wheels, states }
    }

    /// The aircraft with nothing on and its gear up.
    pub fn clean(&self) -> &State {
        &self.states[0]
    }

    /// What it may have on or open: `gear` is its landing gear, down. Its points and hulls
    /// come on top of the clean aircraft's.
    pub fn additions(&self) -> &[State] {
        &self.states[1..]
    }

    pub fn addition(&self, name: &str) -> Option<&State> {
        self.additions().iter().find(|state| state.name == name)
    }
}
