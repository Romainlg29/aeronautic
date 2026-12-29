//! From a model and how it stands to what shines of it.
use crate::bands::CaptureBand;
use crate::nozzle::Nozzle;
use crate::plume::{Exhaust, Plume};
use crate::view::{Scene, Surface};
use aeronautic_airframe::{Bvh, Error, Frame, Model, Selection, State, matches};

/// How well a material shines.
#[derive(Clone, Debug, PartialEq)]
pub struct Emitter {
    /// Of materials' names, in which `*` stands for anything
    pub pattern: String,
    /// Over a blackbody, 0 to 1
    pub emissivity: f32,
}

/// A model, and what holds for all of its states.
pub struct Airframe {
    pub model: Model,
    pub common: State,
    pub without_materials: Vec<String>,
    pub emitters: Vec<Emitter>,
    /// Of what no emitter names
    pub emissivity: f32,
    pub keeps_hidden: bool,
    pub frame: Frame,
    /// The nodes where exhausts leave, or none for those the rig says
    pub engines: Vec<String>,
    /// How wide the nozzles are on dry thrust, or nothing to measure them
    pub nozzle_radius_meters: Option<f32>,
    /// On dry thrust and at full reheat
    pub exhausts: [Exhaust; 2],
}

impl Airframe {
    /// What shines in each state, or what is wrong with the first that has a fault.
    pub fn scenes(&self, states: &[State], bands: &[CaptureBand]) -> Result<Vec<Scene>, Error> {
        states
            .iter()
            .map(|state| {
                self.scene(state, bands)
                    .map_err(|error| Error::new(format!("state {:?}: {error}", state.name)))
            })
            .collect()
    }

    fn scene(&self, state: &State, bands: &[CaptureBand]) -> Result<Scene, Error> {
        let both = [&self.common, state];
        let (model, pose) = self.model.in_states(&both)?;
        let mut selection = Selection::everything()
            .without_nodes(both.iter().flat_map(|state| &state.without))
            .without_materials(&self.without_materials);

        if !self.keeps_hidden {
            selection = selection.without_hidden(&model);
        }
        self.check(&model, &selection)?;
        let emissivities: Vec<f32> =
            model.materials.iter().map(|material| self.emissivity_of(&material.name)).collect();
        let surfaces: Vec<Surface> = model
            .mesh(&pose, &selection, &self.frame)
            .triangles
            .into_iter()
            .map(|triangle| Surface {
                corners: triangle.corners,
                emissivity: emissivities[triangle.material as usize],
            })
            .collect();

        if surfaces.is_empty() {
            return Err(Error::new("nothing is left of the model"));
        }
        let places = model.places(&pose, &self.frame, &model.exhausts(&self.engines)?);
        let walls = Bvh::new(&surfaces.iter().map(|surface| surface.corners).collect::<Vec<_>>());
        let nozzles: Vec<Nozzle> = places
            .into_iter()
            .map(|place| match self.nozzle_radius_meters {
                Some(radius_meters) => Ok(Nozzle { place, radius_meters }),
                None => Nozzle::measure(place, &walls),
            })
            .collect::<Result<_, _>>()?;
        let plumes = nozzles
            .iter()
            .map(|nozzle| {
                self.exhausts.map(|exhaust| {
                    let radius_meters = nozzle.radius_meters * exhaust.widening_from(self.exhausts[0]);

                    Plume::new(exhaust, radius_meters, bands)
                })
            })
            .collect();

        Ok(Scene { surfaces, nozzles, plumes })
    }

    /// A misspelt name would change what is measured without a word.
    fn check(&self, model: &Model, selection: &Selection) -> Result<(), Error> {
        let emitting = Selection::everything()
            .without_materials(self.emitters.iter().map(|emitter| emitter.pattern.as_str()));
        let unmatched = [selection.unmatched(model), emitting.unmatched(model)].concat();

        if unmatched.is_empty() {
            return Ok(());
        }

        Err(Error::new(format!("no part or material of the model fits {unmatched:?}")))
    }

    fn emissivity_of(&self, material: &str) -> f32 {
        self.emitters
            .iter()
            .rev()
            .find(|emitter| matches(&emitter.pattern, material))
            .map_or(self.emissivity, |emitter| emitter.emissivity)
    }
}
