//! How an aircraft stands: wheels up, a bay open, something under its wings.
use crate::{Error, Model, Pose};
use serde::Deserialize;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::str::FromStr;

/// One state of the file. What it says comes on top of what holds for all.
#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(deny_unknown_fields, default)]
pub struct State {
    pub name: String,
    /// Clips, and how far through each, from 0 to 1
    pub play: BTreeMap<String, f32>,
    /// Nodes to leave out
    pub without: Vec<String>,
    pub attach: Vec<Attachment>,
    /// What it weighs more than the aircraft without it, which only flight-capture reads
    #[serde(rename = "massKilograms")]
    pub mass_kilograms: f32,
}

/// A part of another model, and the node to hang it from.
#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Attachment {
    /// Its name, or a path as `HP_Left/HP_Pylon` where several share it
    pub to: String,
    /// From the folder of the file that names it
    pub model: PathBuf,
    pub node: String,
}

impl FromStr for Attachment {
    type Err = String;

    /// `HP_Wing_L_01=stores.glb#STORE_Pylon`
    fn from_str(text: &str) -> Result<Self, String> {
        let parts = text.split_once('=').and_then(|(to, part)| Some((to, part.rsplit_once('#')?)));
        let (to, (model, node)) = parts
            .ok_or("pass the node to hang it from, a model and its node, as HP_L=stores.glb#STORE_Pylon")?;

        Ok(Self { to: to.into(), model: model.into(), node: node.into() })
    }
}

/// Reads a file of states: a JSON list.
pub fn read_states(path: &Path) -> Result<Vec<State>, Error> {
    let wrong = |error: &dyn std::fmt::Display| Error::new(format!("{}: {error}", path.display()));
    let text = std::fs::read_to_string(path).map_err(|error| wrong(&error))?;
    let mut states: Vec<State> = serde_json::from_str(&text).map_err(|error| wrong(&error))?;
    let folder = path.parent().unwrap_or(Path::new("."));

    if states.is_empty() || states.iter().any(|state| state.name.is_empty()) {
        return Err(wrong(&"lists no state, or one without a name"));
    }
    for attachment in states.iter_mut().flat_map(|state| &mut state.attach) {
        attachment.model = folder.join(&attachment.model);
    }

    Ok(states)
}

impl Model {
    /// The model with what some states hang from it, and in the pose that they ask for,
    /// one on top of the other.
    pub fn in_states(&self, states: &[&State]) -> Result<(Self, Pose), Error> {
        let mut model = self.clone();

        for attachment in states.iter().flat_map(|state| &state.attach) {
            model.attach(&attachment.to, &Self::open(&attachment.model)?, &attachment.node)?;
        }
        let mut pose = model.rest_pose();

        for (clip, fraction) in states.iter().flat_map(|state| &state.play) {
            pose.play(&model, clip, *fraction)?;
        }

        Ok((model, pose))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_what_a_state_weighs() {
        let states: Vec<State> =
            serde_json::from_str(r#"[{ "name": "bomb", "massKilograms": 227 }, { "name": "bay" }]"#).unwrap();

        assert_eq!(states.iter().map(|state| state.mass_kilograms).collect::<Vec<_>>(), [227.0, 0.0]);
    }

    #[test]
    fn reads_an_attachment() {
        let found: Attachment = "HP_L=stores.glb#STORE_Pylon".parse().unwrap();

        assert_eq!((found.to.as_str(), found.node.as_str()), ("HP_L", "STORE_Pylon"));
        assert!("HP_L=stores.glb".parse::<Attachment>().is_err());
    }
}
