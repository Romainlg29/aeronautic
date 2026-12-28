use crate::glb::Track;
use crate::{Error, Model};
use glam::{Mat4, Quat, Vec3};

/// Where a node is in its parent.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Place {
    pub translation: Vec3,
    pub rotation: Quat,
    pub scale: Vec3,
}

impl Place {
    pub fn matrix(&self) -> Mat4 {
        Mat4::from_scale_rotation_translation(self.scale, self.rotation, self.translation)
    }
}

/// How a model stands: its gear up or down, a bay open. Begins as `Model::rest_pose`.
#[derive(Clone, Debug, PartialEq)]
pub struct Pose {
    pub(crate) places: Vec<Place>,
}

impl Pose {
    /// Moves the parts that a clip moves to where they are `fraction` of the way
    /// through it, from 0, its start, to 1, its end.
    pub fn play(&mut self, model: &Model, clip: &str, fraction: f32) -> Result<(), Error> {
        let found = model.clips.iter().find(|known| known.name == clip).ok_or_else(|| {
            let known: Vec<_> = model.clip_names().collect();

            Error::new(format!("no clip is called {clip:?}. The model has {known:?}"))
        })?;
        let seconds = found.start + (found.end - found.start) * fraction.clamp(0.0, 1.0);

        for channel in &found.channels {
            let place = &mut self.places[channel.node];

            match &channel.track {
                Track::Translation(keys) => place.translation = keys.at(seconds, Vec3::lerp),
                Track::Scale(keys) => place.scale = keys.at(seconds, Vec3::lerp),
                Track::Rotation(keys) => place.rotation = keys.at(seconds, Quat::slerp),
            }
        }

        Ok(())
    }

    /// Turns a node by an angle about one of its own axes, on top of where it is.
    pub fn turn(&mut self, node: usize, axis: Vec3, radians: f32) {
        self.places[node].rotation *= Quat::from_axis_angle(axis, radians);
    }
}
