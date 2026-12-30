//! From a model and how it stands to its skin.
use crate::skin::{Skin, Surface};
use aeronautic_airframe::{Error, Frame, Material, Model, Selection, State, matches};

/// How well a material sends light back.
#[derive(Clone, Debug, PartialEq)]
pub struct Paint {
    /// Of materials' names, in which `*` stands for anything
    pub pattern: String,
    /// 0 is black and 1 white
    pub reflectance: f32,
}

/// A model, and what holds for all of its states.
pub struct Airframe {
    pub model: Model,
    pub common: State,
    pub without_materials: Vec<String>,
    pub paints: Vec<Paint>,
    /// Of what no paint names, where a texture has the color
    pub reflectance: f32,
    pub keeps_hidden: bool,
    pub frame: Frame,
}

impl Airframe {
    /// The skin in each state, or what is wrong with the first that has a fault.
    pub fn skins(&self, states: &[State]) -> Result<Vec<Skin>, Error> {
        states
            .iter()
            .map(|state| {
                self.skin(state).map_err(|error| Error::new(format!("state {:?}: {error}", state.name)))
            })
            .collect()
    }

    /// The textured materials whose color is a guess.
    pub fn guessed(&self) -> impl Iterator<Item = &str> {
        self.model
            .materials
            .iter()
            .filter(|material| material.reflectance.is_none() && self.paint_of(&material.name).is_none())
            .map(|material| material.name.as_str())
            .filter(|name| !name.is_empty())
    }

    fn skin(&self, state: &State) -> Result<Skin, Error> {
        let both = [&self.common, state];
        let (model, pose) = self.model.in_states(&both)?;
        let mut selection = Selection::everything()
            .without_nodes(both.iter().flat_map(|state| &state.without))
            .without_materials(&self.without_materials);

        if !self.keeps_hidden {
            selection = selection.without_hidden(&model);
        }
        self.check(&model, &selection)?;
        let reflectances: Vec<f32> =
            model.materials.iter().map(|material| self.reflectance_of(material)).collect();
        let surfaces: Vec<Surface> = model
            .mesh(&pose, &selection, &self.frame)
            .triangles
            .into_iter()
            .map(|triangle| Surface {
                corners: triangle.corners,
                reflectance: reflectances[triangle.material as usize],
            })
            .collect();

        if surfaces.is_empty() {
            return Err(Error::new("nothing is left of the model"));
        }

        Ok(Skin::new(surfaces))
    }

    /// A misspelt name would change what is measured without a word.
    fn check(&self, model: &Model, selection: &Selection) -> Result<(), Error> {
        let painted =
            Selection::everything().without_materials(self.paints.iter().map(|paint| paint.pattern.as_str()));
        let unmatched = [selection.unmatched(model), painted.unmatched(model)].concat();

        if unmatched.is_empty() {
            return Ok(());
        }

        Err(Error::new(format!("no part or material of the model fits {unmatched:?}")))
    }

    fn paint_of(&self, material: &str) -> Option<f32> {
        self.paints
            .iter()
            .rev()
            .find(|paint| matches(&paint.pattern, material))
            .map(|paint| paint.reflectance)
    }

    fn reflectance_of(&self, material: &Material) -> f32 {
        self.paint_of(&material.name).or(material.reflectance).unwrap_or(self.reflectance).clamp(0.0, 1.0)
    }
}
