//! Which part of the aircraft each node of its model is.
use aeronautic_airframe::{Error, Model, matches};
use aeronautic_hit_map::NAME_BYTES;
use glam::Vec3;
use serde::Deserialize;
use std::path::Path;

/// What the nodes are that no part names.
const REST: &str = "airframe";

/// A box along the axes of the model's own frame.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Extent {
    pub least: [f32; 3],
    pub greatest: [f32; 3],
}

impl Extent {
    pub fn holds(&self, place: Vec3) -> bool {
        place.cmpge(self.least.into()).all() && place.cmple(self.greatest.into()).all()
    }
}

/// A part of the aircraft that can be hit by itself.
#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(deny_unknown_fields, default)]
pub struct Part {
    pub name: String,
    /// Patterns of nodes' names: they and what is below them, up to those of another part
    pub nodes: Vec<String>,
    /// Only what of these nodes is in this box, for a model that is all one mesh
    pub within: Option<Extent>,
    /// Solid boxes under the skin, for what is not modelled, as a fuel tank
    pub inside: Vec<Extent>,
}

impl Part {
    fn names(&self, node: &str) -> bool {
        self.nodes.iter().any(|pattern| matches(pattern, node))
    }
}

/// Reads a file of parts: a JSON list.
pub fn read_parts(path: &Path) -> Result<Vec<Part>, Error> {
    let wrong = |error: &dyn std::fmt::Display| Error::new(format!("{}: {error}", path.display()));
    let text = std::fs::read_to_string(path).map_err(|error| wrong(&error))?;
    let parts: Vec<Part> = serde_json::from_str(&text).map_err(|error| wrong(&error))?;

    check(&parts).map_err(|error| wrong(&error))?;
    Ok(parts)
}

fn check(parts: &[Part]) -> Result<(), Error> {
    for (index, part) in parts.iter().enumerate() {
        let name = &part.name;
        let is_backwards = |extent: &Extent| (0..3).any(|axis| extent.least[axis] >= extent.greatest[axis]);

        if name.is_empty() || name.len() > NAME_BYTES {
            return Err(Error::new(format!("part {name:?} needs a name of 1 to {NAME_BYTES} bytes")));
        }
        if parts[..index].iter().any(|other| other.name == *name) {
            return Err(Error::new(format!("two parts are called {name:?}: give one all of their nodes")));
        }
        if part.nodes.is_empty() && part.inside.is_empty() {
            return Err(Error::new(format!("part {name:?} has neither nodes nor inside")));
        }
        if part.within.iter().chain(&part.inside).any(is_backwards) {
            return Err(Error::new(format!("a box of {name:?} has a least corner that is not the least")));
        }
    }

    Ok(())
}

/// The parts of a model that names none: the first nodes that are side by side in it.
pub fn default_parts(model: &Model) -> Vec<Part> {
    let children =
        |of: Option<usize>| (0..model.nodes.len()).filter(move |at| model.nodes[*at].parent == of).collect();
    let mut level: Vec<usize> = children(None);

    while let [only] = level[..] {
        let below: Vec<usize> = children(Some(only));

        if below.is_empty() {
            break;
        }
        level = below;
    }
    let mut parts: Vec<Part> = Vec::new();

    for name in level.into_iter().map(|node| &model.nodes[node].name) {
        let short = &name[..name.floor_char_boundary(NAME_BYTES)];

        if !name.is_empty() && parts.iter().all(|part| part.name != short) {
            parts.push(Part { name: short.into(), nodes: vec![name.clone()], ..Part::default() });
        }
    }

    parts
}

/// The parts in the order of the file, and the one that has the rest.
#[derive(Clone, Debug)]
pub struct Parts {
    pub list: Vec<Part>,
    rest: u8,
}

impl Parts {
    /// Checks that every pattern fits a node of one of the models, as those of an
    /// aircraft in its states: a misspelt one would leave a part out without a word.
    pub fn new(mut list: Vec<Part>, models: &[&Model]) -> Result<Self, Error> {
        check(&list)?;
        let is_missing = |pattern: &&String| {
            !models.iter().flat_map(|model| &model.nodes).any(|node| matches(pattern, &node.name))
        };
        let missing: Vec<&String> = list.iter().flat_map(|part| &part.nodes).filter(is_missing).collect();

        if !missing.is_empty() {
            return Err(Error::new(format!("no node of the model fits {missing:?}")));
        }
        let rest = list.iter().position(|part| part.name == REST).unwrap_or(list.len());

        if rest == list.len() {
            list.push(Part { name: REST.into(), ..Part::default() });
        }
        if list.len() > usize::from(u8::MAX) {
            return Err(Error::new(format!("{} parts, and a file has at most 254", list.len() - 1)));
        }

        Ok(Self { list, rest: rest as u8 })
    }

    /// Whether the last part is one that the list did not have.
    pub fn has_added_rest(&self) -> bool {
        self.list.last().is_some_and(|part| part.nodes.is_empty() && part.inside.is_empty())
    }

    /// The parts a node can be of, by its own name first and then by those above it.
    pub fn of_node(&self, model: &Model, node: usize) -> Vec<u8> {
        let of_name = |name| {
            (0..self.list.len()).filter(move |part| self.list[*part].names(name)).map(|part| part as u8)
        };

        model.lineage(node).flat_map(of_name).collect()
    }

    /// Which of a node's parts has a place.
    pub fn at(&self, candidates: &[u8], place: Vec3) -> u8 {
        let has = |part: &&u8| self.list[usize::from(**part)].within.is_none_or(|within| within.holds(place));

        candidates.iter().find(has).copied().unwrap_or(self.rest)
    }
}
