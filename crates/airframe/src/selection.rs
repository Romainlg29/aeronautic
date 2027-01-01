use crate::Model;

/// Which parts of a model to keep. A pattern is a name in which `*` stands for
/// anything. A node's pattern holds for everything below it.
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Selection {
    only_nodes: Vec<String>,
    without_nodes: Vec<String>,
    without_materials: Vec<String>,
}

impl Selection {
    pub fn everything() -> Self {
        Self::default()
    }

    /// Keeps these nodes and what is below them, and nothing else.
    pub fn only_nodes<S: Into<String>>(mut self, patterns: impl IntoIterator<Item = S>) -> Self {
        self.only_nodes.extend(patterns.into_iter().map(Into::into));
        self
    }

    pub fn without_nodes<S: Into<String>>(mut self, patterns: impl IntoIterator<Item = S>) -> Self {
        self.without_nodes.extend(patterns.into_iter().map(Into::into));
        self
    }

    pub fn without_materials<S: Into<String>>(mut self, patterns: impl IntoIterator<Item = S>) -> Self {
        self.without_materials.extend(patterns.into_iter().map(Into::into));
        self
    }

    /// Leaves out what the model's rig says is not there in flight: `Node::is_hidden`.
    pub fn without_hidden(self, model: &Model) -> Self {
        self.without_nodes(model.nodes.iter().filter(|node| node.is_hidden()).map(|node| node.name.clone()))
    }

    /// Whether a node is kept, by its own name and those of the nodes above it.
    pub(crate) fn keeps_node<'a>(&self, mut lineage: impl Iterator<Item = &'a str> + Clone) -> bool {
        let is_left_out = lineage.clone().any(|name| matches_any(&self.without_nodes, name));

        !is_left_out
            && (self.only_nodes.is_empty() || lineage.any(|name| matches_any(&self.only_nodes, name)))
    }

    pub(crate) fn keeps_material(&self, name: &str) -> bool {
        !matches_any(&self.without_materials, name)
    }

    /// Patterns that fit nothing of a model: likely a mistake, or a model that calls its
    /// parts something else.
    pub fn unmatched(&self, model: &Model) -> Vec<&str> {
        let of_nodes = [&self.only_nodes, &self.without_nodes]
            .into_iter()
            .flatten()
            .filter(|pattern| !model.nodes.iter().any(|node| matches(pattern, &node.name)));
        let of_materials = self
            .without_materials
            .iter()
            .filter(|pattern| !model.materials.iter().any(|material| matches(pattern, &material.name)));

        of_nodes.chain(of_materials).map(String::as_str).collect()
    }
}

fn matches_any(patterns: &[String], name: &str) -> bool {
    patterns.iter().any(|pattern| matches(pattern, name))
}

/// Whether a name fits a pattern in which `*` stands for anything.
pub fn matches(pattern: &str, name: &str) -> bool {
    let Some((start, rest)) = pattern.split_once('*') else {
        return pattern == name;
    };
    let Some(left) = name.strip_prefix(start) else {
        return false;
    };

    (0..=left.len()).any(|at| left.is_char_boundary(at) && matches(rest, &left[at..]))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn matches_a_star_anywhere() {
        assert!(matches("CKPT_*", "CKPT_Seat"));
        assert!(matches("*_L", "GEAR_Main_L"));
        assert!(matches("DOOR_*_L", "DOOR_Bay_L"));
        assert!(!matches("DOOR_*_L", "DOOR_Bay_R"));
        assert!(!matches("CKPT", "CKPT_Seat"));
    }

    #[test]
    fn leaves_out_what_is_below_a_node() {
        let selection = Selection::everything().without_nodes(["CKPT_*"]);

        assert!(!selection.keeps_node(["Knob", "CKPT_Panel", "ROOT"].into_iter()));
        assert!(selection.keeps_node(["AIRFRAME_Skin", "ROOT"].into_iter()));
    }
}
