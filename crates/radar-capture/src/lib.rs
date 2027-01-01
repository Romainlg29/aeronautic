//! Captures how large an aircraft looks to a radar from its 3D model, on the GPU.
//! `docs/design/radar-cross-section.md` has the physics and how far to trust it.
pub mod bands;
pub mod capture;
pub mod edges;
pub mod facets;
pub mod finished;
pub mod layers;
pub mod looks;
pub mod passes;
pub mod scatterer;
pub mod solver;
pub mod states;
