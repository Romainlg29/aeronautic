use crate::glb::{self, Clip, Primitive};
use crate::pose::Place;
use crate::{Error, Frame, Mesh, Pose, Selection, Triangle};
use glam::{Mat4, Vec3};
use serde_json::Value;
use std::path::Path;

/// One node of a model: a part, or what a part turns about.
#[derive(Clone, Debug)]
pub struct Node {
    /// Empty when the model does not name it
    pub name: String,
    pub parent: Option<usize>,
    /// Its rest place in its parent
    pub rest: Mat4,
    /// The rig's own notes on it, as `ctrl_type` or `axis`. Null when there are none
    pub extras: Value,
    pub(crate) place: Place,
    pub(crate) primitives: Vec<Primitive>,
}

impl Node {
    /// Whether the rig says to leave it out of an aircraft in flight: a part that is
    /// not shown by default, as a pylon, or that stays on the ground, as chocks.
    pub fn is_hidden(&self) -> bool {
        self.extras["visible_default"] == false || self.extras["on_ground"] == true
    }
}

#[derive(Clone, Debug, PartialEq)]
pub struct Material {
    pub name: String,
    /// Whether nothing of it shows, as a box that only catches the pointer
    pub is_invisible: bool,
}

/// An aircraft as its `.glb` has it. Reads meshopt, quantized and `PORTFOLIO_planes`
/// geometry, and leaves textures alone.
#[derive(Clone, Debug)]
pub struct Model {
    /// A parent always comes before its children
    pub nodes: Vec<Node>,
    pub materials: Vec<Material>,
    pub(crate) clips: Vec<Clip>,
}

impl Model {
    pub fn open(path: impl AsRef<Path>) -> Result<Self, Error> {
        let path = path.as_ref();
        let named = |error: &dyn std::fmt::Display| Error::new(format!("{}: {error}", path.display()));
        let bytes = std::fs::read(path).map_err(|error| named(&error))?;

        Self::parse(&bytes).map_err(|error| named(&error))
    }

    /// Reads the bytes of a `.glb`.
    pub fn parse(bytes: &[u8]) -> Result<Self, Error> {
        glb::read(bytes)
    }

    pub fn clip_names(&self) -> impl Iterator<Item = &str> {
        self.clips.iter().map(|clip| clip.name.as_str())
    }

    pub fn find_node(&self, name: &str) -> Option<usize> {
        self.nodes.iter().position(|node| node.name == name)
    }

    /// As the file has it, before any clip.
    pub fn rest_pose(&self) -> Pose {
        Pose { places: self.nodes.iter().map(|node| node.place).collect() }
    }

    /// Hangs a part of another model from a node, as a missile from its hardpoint. The
    /// part's own place in its model is forgotten, and poses taken before are of no use.
    pub fn attach(&mut self, to: &str, other: &Model, part: &str) -> Result<(), Error> {
        let missing = |name: &str| Error::new(format!("no node is called {name:?}"));
        let parent = self.find_node(to).ok_or_else(|| missing(to))?;
        let root = other.find_node(part).ok_or_else(|| missing(part))?;
        let first_material = self.materials.len();
        let mut moved = vec![None; other.nodes.len()];

        for (index, node) in other.nodes.iter().enumerate().skip(root) {
            let above = if index == root { Some(parent) } else { node.parent.and_then(|at| moved[at]) };
            let Some(above) = above else { continue };
            let mut copy = Node { parent: Some(above), ..node.clone() };

            if index == root {
                copy.place = Place { translation: Vec3::ZERO, ..node.place };
                copy.rest = copy.place.matrix();
            }
            for primitive in &mut copy.primitives {
                primitive.material += first_material;
            }
            moved[index] = Some(self.nodes.len());
            self.nodes.push(copy);
        }
        self.materials.extend(other.materials.iter().cloned());

        Ok(())
    }

    /// Where each node is in the model, in this pose.
    pub fn node_matrices(&self, pose: &Pose) -> Vec<Mat4> {
        let mut matrices: Vec<Mat4> = Vec::with_capacity(self.nodes.len());

        for (node, place) in self.nodes.iter().zip(&pose.places) {
            let above = node.parent.map_or(Mat4::IDENTITY, |parent| matrices[parent]);

            matrices.push(above * place.matrix());
        }

        matrices
    }

    /// The names of a node and of those above it, itself first.
    pub fn lineage(&self, node: usize) -> impl Iterator<Item = &str> + Clone {
        std::iter::successors(Some(node), |at| self.nodes[*at].parent).map(|at| self.nodes[at].name.as_str())
    }

    /// The model in a pose, as triangles in the canonical frame. Leaves out invisible
    /// materials and triangles without area.
    pub fn mesh(&self, pose: &Pose, selection: &Selection, frame: &Frame) -> Mesh {
        let to_canonical = frame.to_canonical();
        let matrices = self.node_matrices(pose);
        let mut triangles = Vec::new();

        for (index, node) in self.nodes.iter().enumerate() {
            if node.primitives.is_empty() || !selection.keeps_node(self.lineage(index)) {
                continue;
            }
            let matrix = to_canonical * matrices[index];

            for primitive in &node.primitives {
                let material = &self.materials[primitive.material];

                if material.is_invisible || !selection.keeps_material(&material.name) {
                    continue;
                }
                triangles.extend(primitive.triangles().filter_map(|corners| {
                    let corners = corners.map(|corner| matrix.transform_point3(corner));
                    let across = (corners[1] - corners[0]).cross(corners[2] - corners[0]);

                    (across.length_squared() > 0.0).then_some(Triangle {
                        corners,
                        node: index as u32,
                        material: primitive.material as u32,
                    })
                }));
            }
        }

        Mesh { triangles }
    }
}
