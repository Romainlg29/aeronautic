//! From a model and how it stands to what is in each sensor's way.
use crate::sensors::{Aperture, Sensor};
use aeronautic_airframe::{Bvh, Error, Frame, Model, Selection, State, matches};
use aeronautic_blind_spots::from_gltf;
use glam::{Mat4, Vec3};
use std::sync::Arc;

/// A model, and what holds for all of its states.
pub struct Airframe {
    pub model: Model,
    pub common: State,
    pub without_materials: Vec<String>,
    pub keeps_hidden: bool,
    pub frame: Frame,
}

/// An aircraft in one state, in the canonical frame: x aft, y up, z along the left wing.
pub struct Scene {
    pub tree: Bvh,
    /// What each triangle is of: its part's name and its material's
    pub parts: Vec<[Arc<str>; 2]>,
    pub views: Vec<View>,
}

/// What one sensor has around it.
pub struct View {
    /// None in a state that does not have the sensor, as one in a pod
    pub eyes: Vec<Eye>,
    /// By triangle: whether it is in the way, and not glass or a radome
    pub hides: Vec<bool>,
}

/// One aperture.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Eye {
    pub place: Vec3,
    pub toward: Vec3,
    /// The cosine of half its field of view, -1 for all round
    pub least_cosine: f32,
}

impl Eye {
    pub fn covers(&self, along: Vec3) -> bool {
        self.least_cosine <= -1.0 || along.dot(self.toward) >= self.least_cosine
    }
}

impl View {
    /// Whether any aperture sees along a direction, a unit vector.
    pub fn sees(&self, tree: &Bvh, along: Vec3) -> bool {
        self.eyes.iter().any(|eye| {
            eye.covers(along) && !tree.is_blocked(eye.place, along, |triangle| self.hides[triangle as usize])
        })
    }

    pub fn middle(&self) -> Option<Vec3> {
        let sum = self.eyes.iter().map(|eye| eye.place).sum::<Vec3>();

        (!self.eyes.is_empty()).then(|| sum / self.eyes.len() as f32)
    }
}

impl Airframe {
    /// Each state, or what is wrong with the first that has a fault.
    pub fn scenes(&self, states: &[State], sensors: &[Sensor]) -> Result<Vec<Scene>, Error> {
        let scenes = states
            .iter()
            .map(|state| {
                self.scene(state, sensors)
                    .map_err(|error| Error::new(format!("state {:?}: {error}", state.name)))
            })
            .collect::<Result<Vec<_>, _>>()?;

        for (at, sensor) in sensors.iter().enumerate() {
            if scenes.iter().all(|scene| scene.views[at].eyes.is_empty()) {
                let nodes: Vec<_> = sensor.from.iter().filter_map(|from| from.node.as_deref()).collect();

                return Err(Error::new(format!("sensor {:?}: the model has no node {nodes:?}", sensor.name)));
            }
        }

        Ok(scenes)
    }

    fn scene(&self, state: &State, sensors: &[Sensor]) -> Result<Scene, Error> {
        let both = [&self.common, state];
        let (model, pose) = self.model.in_states(&both)?;
        let mut selection = Selection::everything()
            .without_nodes(both.iter().flat_map(|state| &state.without))
            .without_materials(&self.without_materials);

        if !self.keeps_hidden {
            selection = selection.without_hidden(&model);
        }
        let unmatched = selection.unmatched(&model);

        if !unmatched.is_empty() {
            return Err(Error::new(format!("no part or material of the model fits {unmatched:?}")));
        }
        let triangles = model.mesh(&pose, &selection, &self.frame).triangles;

        if triangles.is_empty() {
            return Err(Error::new("nothing is left of the model"));
        }
        let to_canonical = self.frame.to_canonical();
        let places: Vec<Mat4> =
            model.node_matrices(&pose).into_iter().map(|matrix| to_canonical * matrix).collect();
        let views = sensors
            .iter()
            .map(|sensor| {
                let eyes = eyes(&model, &places, sensor)?;

                // What a pod sees through is not there without it
                if eyes.is_empty() {
                    return Ok(View { eyes, hides: Vec::new() });
                }
                let [nodes, materials] = see_through(&model, &sensor.through)?;
                let hides = triangles
                    .iter()
                    .map(|triangle| !nodes[triangle.node as usize] && !materials[triangle.material as usize])
                    .collect();

                Ok(View { eyes, hides })
            })
            .collect::<Result<_, Error>>()?;

        // A mesh often has no name of its own, and the node above it has
        let nodes: Vec<Arc<str>> = (0..model.nodes.len())
            .map(|node| model.lineage(node).find(|name| !name.is_empty()).unwrap_or_default().into())
            .collect();
        let materials: Vec<Arc<str>> =
            model.materials.iter().map(|material| material.name.as_str().into()).collect();

        Ok(Scene {
            tree: Bvh::new(&triangles.iter().map(|triangle| triangle.corners).collect::<Vec<_>>()),
            parts: triangles
                .iter()
                .map(|triangle| {
                    [&nodes[triangle.node as usize], &materials[triangle.material as usize]].map(Arc::clone)
                })
                .collect(),
            views,
        })
    }
}

/// Which nodes and which materials some patterns fit. A misspelt one would hide the sky
/// from a sensor without a word.
fn see_through(model: &Model, patterns: &[String]) -> Result<[Vec<bool>; 2], Error> {
    let named = model.nodes.iter().map(|node| node.name.as_str());
    let names: Vec<&str> =
        named.chain(model.materials.iter().map(|material| material.name.as_str())).collect();

    if let Some(pattern) = patterns.iter().find(|pattern| !names.iter().any(|name| matches(pattern, name))) {
        return Err(Error::new(format!("no part or material of the model fits {pattern:?}, to see through")));
    }
    let fits = |name: &str| patterns.iter().any(|pattern| matches(pattern, name));

    Ok([
        (0..model.nodes.len()).map(|node| model.lineage(node).any(fits)).collect(),
        model.materials.iter().map(|material| fits(&material.name)).collect(),
    ])
}

fn eyes(model: &Model, places: &[Mat4], sensor: &Sensor) -> Result<Vec<Eye>, Error> {
    let missing = |from: &Aperture| from.node.as_ref().is_some_and(|name| model.find_node(name).is_none());

    // A pod that this state does not carry. With only some of them, a name is misspelt
    if sensor.from.iter().all(missing) {
        return Ok(Vec::new());
    }

    sensor
        .from
        .iter()
        .map(|from| {
            let matrix = match &from.node {
                None => None,
                Some(name) => Some(
                    places[model.find_node(name).ok_or_else(|| {
                        Error::new(format!("sensor {:?}: the model has no node {name:?}", sensor.name))
                    })?],
                ),
            };
            let place = matrix.map_or(Vec3::ZERO, |matrix| matrix.w_axis.truncate());
            let own = matrix.map_or(Vec3::NEG_X, |matrix| matrix.transform_vector3(Vec3::NEG_Z));
            let toward = from.toward.map_or(own, |toward| from_gltf(toward).into());
            let degrees = from.field_of_view_degrees.unwrap_or(360.0);

            Ok(Eye {
                place: place + Vec3::from(from_gltf(from.offset_meters)),
                toward: toward.normalize_or(Vec3::NEG_X),
                least_cosine: if degrees >= 360.0 { -1.0 } else { (0.5 * degrees).to_radians().cos() },
            })
        })
        .collect()
}
