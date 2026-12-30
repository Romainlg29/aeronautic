//! Plain wings to check the theories with.
use crate::controls::Panels;
use crate::lattice::Lattice;
use crate::planform::Planform;
use crate::strips::Seen;
use crate::view::{Frame, Side, Triangle, View};
use glam::DVec3;

/// A thin slab, given the leading and the trailing edge at each place out, from the
/// middle to the tip, and mirrored.
pub fn slab(chords: &[(f64, f64, f64)]) -> Vec<Triangle> {
    let mut triangles = Vec::new();

    for pair in chords.windows(2) {
        let [(inner, start, end), (outer, next_start, next_end)] = [pair[0], pair[1]];

        for mirror in [1.0, -1.0] {
            for height in [-0.01, 0.01] {
                let corner = |out: f64, aft: f64| DVec3::new(out * mirror, height, aft);
                let [one, two] = [corner(inner, start), corner(outer, next_start)];
                let [three, four] = [corner(outer, next_end), corner(inner, end)];

                triangles.extend([[one, two, three], [one, three, four]]);
            }
        }
    }

    triangles
}

pub fn above(triangles: &[Triangle]) -> View {
    View::draw(Frame::round(Side::Above, triangles), triangles)
}

pub fn lattice(triangles: &[Triangle]) -> (Planform, Lattice) {
    let above = above(triangles);
    let planform = Planform::read(Seen { above: &above, deep: None }).expect("a wing");
    let panels = Panels::new(&[], above.frame, above.frame);
    let lattice = Lattice::cut(&planform, &[], &panels);

    (planform, lattice)
}
