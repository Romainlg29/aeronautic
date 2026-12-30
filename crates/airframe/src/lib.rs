//! What the capture tools share: an aircraft's model read from a `.glb`, posed, and
//! turned into triangles in the canonical frame, and a GPU to measure them on.
//!
//! ```no_run
//! use aeronautic_airframe::{Frame, Model, Selection};
//!
//! let model = Model::open("jet.glb")?;
//! let mut pose = model.rest_pose();
//!
//! // Wheels up: the clip's last frame
//! pose.play(&model, "ANIM_Gear_Retract", 1.0)?;
//!
//! let selection = Selection::everything().without_nodes(["CKPT_*"]);
//! let mesh = model.mesh(&pose, &selection, &Frame::default());
//!
//! println!("{} triangles", mesh.triangles.len());
//! # Ok::<(), aeronautic_airframe::Error>(())
//! ```
mod bvh;
mod engines;
mod error;
mod frame;
mod glb;
mod gpu;
mod mesh;
mod model;
mod picture;
mod pose;
mod selection;
mod sides;
mod states;

pub use bvh::{Bvh, BvhNode, DEEPEST, Hit};
pub use error::Error;
pub use frame::Frame;
pub use gpu::Gpu;
pub use mesh::{Mesh, Triangle};
pub use model::{Material, Model, Node};
pub use picture::{Axes, Picture};
pub use pose::Pose;
pub use selection::{Selection, matches};
pub use sides::{is_even, on_both_sides};
pub use states::{Attachment, State, read_states};
