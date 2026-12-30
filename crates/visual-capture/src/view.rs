//! What one side of an aircraft shows.
use crate::skin::{Skin, Surface};
use aeronautic_airframe::{Axes, Picture};
use aeronautic_visual_signature::Shown;
use glam::{Vec2, Vec3};

const NOTHING: u32 = u32::MAX;

/// A picture of which surface is seen where, kept from one view to the next.
pub struct Canvas {
    cell_meters: f32,
    picture: Picture<u32>,
}

impl Canvas {
    pub fn new(cell_meters: f32) -> Self {
        Self { cell_meters, picture: Picture::new(cell_meters) }
    }

    /// Looks at an aircraft from far off in the direction `toward`. `shift` moves the picture
    /// by a part of a cell, from 0 to 1 each way.
    pub fn look(&mut self, skin: &Skin, toward: Vec3, shift: Vec2) -> Shown {
        let axes = Axes::new(toward);

        // The corners of the box around it, as they are far fewer than its own
        self.picture.clear(skin.corners().into_iter().map(|corner| axes.project(corner)), shift, NOTHING);
        for (surface, Surface { corners, .. }) in skin.surfaces.iter().enumerate() {
            self.picture.draw(corners.map(|corner| axes.project(corner)), surface as u32);
        }
        let mut shown = Shown::default();

        for surface in self.picture.values().iter().filter(|surface| **surface != NOTHING) {
            shown.square_meters += 1.0;
            for (sum, part) in shown.returned.iter_mut().zip(skin.returned(*surface as usize, toward)) {
                *sum += part;
            }
        }
        let cell = self.cell_meters * self.cell_meters;

        Shown { square_meters: shown.square_meters * cell, returned: shown.returned.map(|sum| sum * cell) }
    }
}
