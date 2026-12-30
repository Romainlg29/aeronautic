//! Captures how an aircraft looks to the eye from its 3D model: how large it is from each
//! side, and how it sends light back. `docs/design/visual-signature.md` has the physics and
//! how far to trust it.
pub mod capture;
pub mod skin;
pub mod states;
pub mod view;
