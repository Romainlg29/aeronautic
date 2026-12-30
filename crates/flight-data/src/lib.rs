//! How an aircraft flies, read from the small file that `aeronautic-flight-capture`
//! writes from its 3D model: what the air pushes it with and turns it by, at any speed
//! and angle, for any stick.
//!
//! It needs nothing, not even `std`, and only adds, multiplies and divides. So a server
//! and a page in WebAssembly work out the same flight, to the last bit.
//!
//! ```no_run
//! use aeronautic_flight_data::{Air, Controls, FlightData};
//!
//! # fn main() -> Result<(), Box<dyn std::error::Error>> {
//! let jet = FlightData::from_bytes(&std::fs::read("jet.flight")?)?;
//! let air = Air {
//!     density_kilograms_per_cubic_meter: 1.225,
//!     speed_meters_per_second: 200.0,
//!     mach: 0.59,
//!     angle_of_attack_radians: 0.05,
//!     ..Air::default()
//! };
//! let push = jet.push(&air, &Controls { pitch: 0.2, ..Controls::default() });
//!
//! println!("{} N of lift, {} N m nose up", push.force[1], push.moment[0]);
//! # Ok(())
//! # }
//! ```
#![no_std]
extern crate alloc;

mod addition;
mod airflow;
mod boom;
mod channel;
mod file;
mod lift;
mod push;
mod sections;

pub use addition::{Addition, Carried, Unknown};
pub use airflow::{Airflow, AirflowPart, AirflowShape};
pub use boom::{Boom, Cut};
pub use channel::Channel;
pub use file::{FlightData, ReadError, Reference, VERSION};
pub use lift::{LiftSpread, Lifting};
pub use push::{Air, Controls, Push};
