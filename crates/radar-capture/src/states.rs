//! How an aircraft stands: wheels up, a bay open, something under its wings.
use crate::facets::Surface;
pub use aeronautic_airframe::State;
use aeronautic_airframe::{Error, Frame, Model, Selection};

/// How much of a wave a material swallows.
#[derive(Clone, Debug, PartialEq)]
pub struct Absorber {
    /// Of materials' names, in which `*` stands for anything
    pub pattern: String,
    pub decibels: f32,
}

/// A model, and what holds for all of its states.
pub struct Airframe {
    pub model: Model,
    pub common: State,
    pub without_materials: Vec<String>,
    pub absorbers: Vec<Absorber>,
    pub keeps_hidden: bool,
    pub frame: Frame,
}

impl Airframe {
    /// What the radar sees in each state. A capture takes hours, so what is wrong with
    /// the last state has to show before the first is measured.
    pub fn surfaces_of_all(&self, states: &[State]) -> Result<Vec<Vec<Surface>>, Error> {
        states
            .iter()
            .map(|state| {
                self.surfaces(state).map_err(|error| Error::new(format!("state {:?}: {error}", state.name)))
            })
            .collect()
    }

    /// What the radar sees of the aircraft in one state.
    pub fn surfaces(&self, state: &State) -> Result<Vec<Surface>, Error> {
        let both = [&self.common, state];
        let (model, pose) = self.model.in_states(&both)?;
        let mut selection = Selection::everything()
            .without_nodes(both.iter().flat_map(|state| &state.without))
            .without_materials(&self.without_materials);

        if !self.keeps_hidden {
            selection = selection.without_hidden(&model);
        }
        self.check(&model, &selection)?;
        let reflections: Vec<f32> =
            model.materials.iter().map(|material| self.reflection(&material.name)).collect();
        let mesh = model.mesh(&pose, &selection, &self.frame);

        if mesh.triangles.is_empty() {
            return Err(Error::new("nothing is left of the model"));
        }

        Ok(mesh
            .triangles
            .into_iter()
            .map(|triangle| Surface {
                corners: triangle.corners,
                reflection: reflections[triangle.material as usize],
            })
            .collect())
    }

    /// A misspelt name would change what is measured without a word.
    fn check(&self, model: &Model, selection: &Selection) -> Result<(), Error> {
        let absorbing = Selection::everything()
            .without_materials(self.absorbers.iter().map(|absorber| absorber.pattern.as_str()));
        let unmatched = [selection.unmatched(model), absorbing.unmatched(model)].concat();

        if unmatched.is_empty() {
            return Ok(());
        }

        Err(Error::new(format!("no part or material of the model fits {unmatched:?}")))
    }

    fn reflection(&self, material: &str) -> f32 {
        self.absorbers
            .iter()
            .rev()
            .find(|absorber| aeronautic_airframe::matches(&absorber.pattern, material))
            .map_or(1.0, |absorber| 10f32.powf(-absorber.decibels / 20.0))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn fighter() -> Airframe {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/docs/public/fighter.glb");

        Airframe {
            model: Model::open(path).unwrap(),
            common: State::default(),
            without_materials: Vec::new(),
            absorbers: vec![Absorber { pattern: "*RAM*".into(), decibels: 20.0 }],
            keeps_hidden: false,
            frame: Frame::default(),
        }
    }

    #[test]
    fn has_metal_and_what_swallows_waves() {
        let surfaces = fighter().surfaces(&State::default()).unwrap();
        let count = |reflection: f32| {
            surfaces.iter().filter(|surface| (surface.reflection - reflection).abs() < 1e-6).count()
        };

        assert!(count(0.1) > 1_000 && count(1.0) > 1_000);
        assert_eq!(count(0.1) + count(1.0), surfaces.len());
    }

    #[test]
    fn says_so_when_a_name_fits_nothing() {
        let state = State { without: vec!["Wheel*".into()], ..State::default() };
        let error = fighter().surfaces(&state).map(|surfaces| surfaces.len()).unwrap_err();

        assert!(error.to_string().contains("Wheel*"), "{error}");
    }

    #[test]
    fn checks_every_state_before_it_gives_one() {
        let named = |name: &str, clip: &str| State {
            name: name.into(),
            play: [(clip.into(), 1.0)].into(),
            ..State::default()
        };
        let states = [named("clean", "ANIM_Gear_Retract"), named("bay open", "ANIM_Bay_Opne")];
        let error = fighter().surfaces_of_all(&states).map(|all| all.len()).unwrap_err().to_string();

        assert!(error.contains("bay open") && error.contains("ANIM_Bay_Opne"), "{error}");
    }
}
