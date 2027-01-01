//! What one side of an aircraft shows, drawn on the CPU as a picture of depths.
use crate::nozzle::Nozzle;
use crate::plume::Plume;
use aeronautic_airframe::{Axes, Picture, is_even};
use glam::{Vec2, Vec3};
use std::f32::consts::TAU;

/// A pipe's inside sends what it does not take up on to its other walls, so that its
/// opening is nearly black.
const CAVITY_EMISSIVITY: f32 = 0.95;
const RIM_CORNERS: usize = 24;
/// How finely a plume is looked at, over its nozzle's radius.
const PLUME_CELL: f32 = 0.5;

/// A piece of the skin.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Surface {
    pub corners: [Vec3; 3],
    pub emissivity: f32,
}

/// What shines of an aircraft in one state.
pub struct Scene {
    pub surfaces: Vec<Surface>,
    pub nozzles: Vec<Nozzle>,
    /// By nozzle: on dry thrust and at full reheat
    pub plumes: Vec<[Plume; 2]>,
}

impl Scene {
    /// Whether it shines to the right as it does to the left.
    pub fn is_even(&self) -> bool {
        let (corners, emissivities): (Vec<_>, Vec<_>) =
            self.surfaces.iter().map(|surface| (surface.corners, surface.emissivity)).unzip();
        // An engine may be left out by hand, and its nozzle still be there
        let has_twin = |nozzle: &Nozzle| self.nozzles.iter().any(|other| nozzle.is_across_from(other));

        self.nozzles.iter().all(has_twin) && is_even(&corners, &emissivities)
    }
}

/// What a view adds up to, in square metres.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Seen {
    pub skin: f32,
    pub engine: f32,
    /// By band: on dry thrust and at full reheat
    pub plumes: Vec<[f32; 2]>,
}

/// A picture, kept from one view to the next.
pub struct Canvas {
    cell_meters: f32,
    bands: usize,
    /// How well what is nearest shines: a nozzle's as a negative number
    picture: Picture<f32>,
    /// The surfaces' corners as the seeker sees them
    projected: Vec<[Vec3; 3]>,
}

/// Points about each nozzle, however wide it is said to be.
fn around(nozzles: &[Nozzle], axes: &Axes) -> impl Iterator<Item = Vec3> {
    nozzles.iter().flat_map(|nozzle| {
        let middle = axes.project(nozzle.place);

        [middle - nozzle.radius_meters, middle + nozzle.radius_meters]
    })
}

impl Canvas {
    pub fn new(cell_meters: f32, bands: usize) -> Self {
        Self { cell_meters, bands, picture: Picture::new(cell_meters), projected: Vec::new() }
    }

    /// Looks at a scene from far off in the direction `toward`. `shift` moves the picture
    /// by a part of a cell, from 0 to 1 each way.
    pub fn look(&mut self, scene: &Scene, toward: Vec3, shift: Vec2) -> Seen {
        let axes = Axes::new(toward);

        let mut projected = std::mem::take(&mut self.projected);

        projected.clear();
        projected.extend(scene.surfaces.iter().map(|surface| surface.corners.map(|at| axes.project(at))));
        self.picture.clear(
            projected.iter().flatten().copied().chain(around(&scene.nozzles, &axes)),
            shift,
            0.0,
        );
        for (corners, surface) in projected.iter().zip(&scene.surfaces) {
            self.picture.draw(*corners, surface.emissivity);
        }
        self.projected = projected;
        if toward.x > 0.0 {
            for nozzle in &scene.nozzles {
                self.draw_opening(nozzle, &axes);
            }
        }
        let mut seen = self.add_up();

        seen.plumes = vec![[0.0; 2]; self.bands];
        for (nozzle, plumes) in scene.nozzles.iter().zip(&scene.plumes) {
            for (kind, plume) in plumes.iter().enumerate() {
                self.look_at_plume(nozzle, plume, &axes, shift, |band, area| {
                    seen.plumes[band][kind] += area;
                });
            }
        }

        seen
    }

    /// The hot inside of a pipe, as a disc across its exit.
    fn draw_opening(&mut self, nozzle: &Nozzle, axes: &Axes) {
        let rim = |corner: usize| {
            let (up, side) = (TAU * corner as f32 / RIM_CORNERS as f32).sin_cos();

            axes.project(nozzle.place + Vec3::new(0.0, up, side) * nozzle.radius_meters)
        };

        for corner in 0..RIM_CORNERS {
            self.picture.draw([axes.project(nozzle.place), rim(corner), rim(corner + 1)], -CAVITY_EMISSIVITY);
        }
    }

    fn add_up(&self) -> Seen {
        let cell = self.cell_meters * self.cell_meters;
        let (skin, engine) = self.picture.values().iter().fold((0.0, 0.0), |(skin, engine), emissivity| {
            (skin + emissivity.max(0.0), engine - emissivity.min(0.0))
        });

        Seen { skin: skin * cell, engine: engine * cell, plumes: Vec::new() }
    }

    fn look_at_plume(
        &self,
        nozzle: &Nozzle,
        plume: &Plume,
        axes: &Axes,
        shift: Vec2,
        mut add: impl FnMut(usize, f32),
    ) {
        let cell = PLUME_CELL * nozzle.radius_meters;
        let corners = plume.corners(nozzle).map(|corner| axes.flat(corner));
        let least = corners.into_iter().reduce(Vec2::min).unwrap_or_default();
        let greatest = corners.into_iter().reduce(Vec2::max).unwrap_or_default();
        let size = ((greatest - least) / cell).ceil() + 1.0;
        let mut seen = vec![0.0; self.bands];

        for row in 0..size.y as usize {
            for column in 0..size.x as usize {
                let at = least + (Vec2::new(column as f32, row as f32) + shift - 0.5) * cell;
                let from = axes.right * at.x + axes.up * at.y;
                let part = ((column * 5 + row * 3) % 8) as f32 / 8.0 + 0.0625;

                plume.look(from - nozzle.place, axes.toward, self.picture.nearest_at(at), part, &mut seen);
            }
        }
        for (band, seen) in seen.into_iter().enumerate() {
            add(band, seen * cell * cell);
        }
    }
}
