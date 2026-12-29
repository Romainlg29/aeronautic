//! Captures how brightly an aircraft shines in the infrared from its 3D model.
//! `docs/design/infrared-signature.md` has the physics and how far to trust it.
pub mod bands;
pub mod capture;
pub mod nozzle;
pub mod planck;
pub mod plume;
pub mod states;
pub mod view;
