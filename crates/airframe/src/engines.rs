use crate::{Error, Frame, Model, Pose};
use glam::Vec3;

impl Model {
    /// The nodes where exhausts leave: those of these names, or with none those whose
    /// extras have `fx_kind: exhaust`.
    pub fn exhausts(&self, names: &[String]) -> Result<Vec<usize>, Error> {
        if names.is_empty() {
            let is_exhaust =
                |node: &usize| self.nodes[*node].extras.get("fx_kind").is_some_and(|kind| kind == "exhaust");

            return Ok((0..self.nodes.len()).filter(is_exhaust).collect());
        }

        names
            .iter()
            .map(|name| {
                self.find_node(name)
                    .ok_or_else(|| Error::new(format!("the model has no node {name} for --engine")))
            })
            .collect()
    }

    /// Where some nodes are in the canonical frame.
    pub fn places(&self, pose: &Pose, frame: &Frame, nodes: &[usize]) -> Vec<Vec3> {
        let matrices = self.node_matrices(pose);
        let to_canonical = frame.to_canonical();

        nodes.iter().map(|node| to_canonical.transform_point3(matrices[*node].w_axis.truncate())).collect()
    }
}
