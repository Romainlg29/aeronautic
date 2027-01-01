//! A tree of boxes over triangles, to find what a ray meets. Laid out for a GPU to read
//! as it is.
use bytemuck::{Pod, Zeroable};
use glam::Vec3;

const LEAF_TRIANGLES: usize = 4;
const BINS: usize = 16;
/// How deep a tree can be, and so how many boxes wait in a walk through it.
pub const DEEPEST: usize = 48;

/// A box, and what is in it: `count` triangles from `first` on, or with a count of 0 the
/// two boxes `first` and `first + 1`.
#[derive(Clone, Copy, Debug, PartialEq, Pod, Zeroable)]
#[repr(C)]
pub struct BvhNode {
    pub least: Vec3,
    pub first: u32,
    pub greatest: Vec3,
    pub count: u32,
}

#[derive(Clone, Debug)]
pub struct Bvh {
    /// The first is around everything
    pub nodes: Vec<BvhNode>,
    /// The triangles in the order that the leaves have them, and which each was
    pub triangles: Vec<[Vec3; 3]>,
    pub order: Vec<u32>,
}

/// What a ray met: which of the triangles as they were given, and how far along.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Hit {
    pub triangle: u32,
    pub distance: f32,
}

#[derive(Clone, Copy)]
struct Bounds {
    least: Vec3,
    greatest: Vec3,
}

impl Bounds {
    const NOTHING: Self = Self { least: Vec3::INFINITY, greatest: Vec3::NEG_INFINITY };

    fn with(self, other: Self) -> Self {
        Self { least: self.least.min(other.least), greatest: self.greatest.max(other.greatest) }
    }

    /// Half of its surface, 0 for nothing.
    fn surface(self) -> f32 {
        let size = (self.greatest - self.least).max(Vec3::ZERO);

        size.x * size.y + size.y * size.z + size.z * size.x
    }
}

struct Item {
    bounds: Bounds,
    middle: Vec3,
    triangle: u32,
}

impl Bvh {
    pub fn new(triangles: &[[Vec3; 3]]) -> Self {
        let mut items: Vec<Item> = triangles
            .iter()
            .enumerate()
            .map(|(index, [a, b, c])| {
                let bounds = Bounds { least: a.min(*b).min(*c), greatest: a.max(*b).max(*c) };

                Item { bounds, middle: (bounds.least + bounds.greatest) * 0.5, triangle: index as u32 }
            })
            .collect();
        let mut nodes = vec![leaf(&items, 0)];
        // A box, its triangles and its depth
        let mut ahead = vec![(0, 0..items.len(), 1)];

        while let Some((node, range, depth)) = ahead.pop() {
            let Some(middle) = split(&mut items[range.clone()], depth) else { continue };
            let (left, right) = (range.start..range.start + middle, range.start + middle..range.end);
            let first = nodes.len();

            nodes.push(leaf(&items[left.clone()], left.start));
            nodes.push(leaf(&items[right.clone()], right.start));
            (nodes[node].first, nodes[node].count) = (first as u32, 0);
            ahead.push((first, left, depth + 1));
            ahead.push((first + 1, right, depth + 1));
        }

        Self {
            nodes,
            triangles: items.iter().map(|item| triangles[item.triangle as usize]).collect(),
            order: items.iter().map(|item| item.triangle).collect(),
        }
    }

    /// Whether a ray meets, however far, any of the triangles that `counts` says yes to, by
    /// their places as they were given. Quicker than `trace`: it stops at the first.
    pub fn is_blocked(&self, from: Vec3, along: Vec3, counts: impl Fn(u32) -> bool) -> bool {
        let inverse = along.recip();
        // Two boxes for each that is opened, and one of them is taken off at once
        let mut ahead = [0u32; DEEPEST + 1];
        let mut waiting = usize::from(!self.triangles.is_empty());

        while waiting > 0 {
            waiting -= 1;
            let node = &self.nodes[ahead[waiting] as usize];

            if !meets_box(node, from, inverse, f32::INFINITY) {
                continue;
            }
            if node.count == 0 {
                ahead[waiting] = node.first;
                ahead[waiting + 1] = node.first + 1;
                waiting += 2;
                continue;
            }
            let mut held = node.first as usize..(node.first + node.count) as usize;

            if held.any(|at| {
                meets_triangle(&self.triangles[at], from, along).is_some() && counts(self.order[at])
            }) {
                return true;
            }
        }

        false
    }

    /// The first triangle, from either side, that a ray meets before `farthest`, in
    /// lengths of `along`.
    pub fn trace(&self, from: Vec3, along: Vec3, farthest: f32) -> Option<Hit> {
        let mut found: Option<Hit> = None;
        let mut nearest = farthest;
        let mut ahead = if self.triangles.is_empty() { Vec::new() } else { vec![0u32] };

        while let Some(node) = ahead.pop() {
            let node = &self.nodes[node as usize];

            if !meets_box(node, from, along.recip(), nearest) {
                continue;
            }
            if node.count == 0 {
                ahead.extend([node.first, node.first + 1]);
                continue;
            }
            for at in node.first..node.first + node.count {
                if let Some(distance) = meets_triangle(&self.triangles[at as usize], from, along)
                    && distance < nearest
                {
                    nearest = distance;
                    found = Some(Hit { triangle: self.order[at as usize], distance });
                }
            }
        }

        found
    }
}

fn leaf(items: &[Item], first: usize) -> BvhNode {
    let bounds = items.iter().fold(Bounds::NOTHING, |bounds, item| bounds.with(item.bounds));

    BvhNode { least: bounds.least, greatest: bounds.greatest, first: first as u32, count: items.len() as u32 }
}

/// Sorts triangles into two boxes where rays cost the least, and says where the second
/// begins.
fn split(items: &mut [Item], depth: usize) -> Option<usize> {
    if items.len() <= LEAF_TRIANGLES || depth == DEEPEST {
        return None;
    }
    let middles = items.iter().fold(Bounds::NOTHING, |bounds, item| {
        bounds.with(Bounds { least: item.middle, greatest: item.middle })
    });
    let size = middles.greatest - middles.least;
    let axis = size.max_position();

    if size[axis] <= 0.0 {
        return None;
    }
    let scale = BINS as f32 / size[axis];
    let bin_of = |item: &Item| (((item.middle[axis] - middles.least[axis]) * scale) as usize).min(BINS - 1);
    let mut bins = [(Bounds::NOTHING, 0usize); BINS];

    for item in items.iter() {
        let (bounds, count) = &mut bins[bin_of(item)];

        *bounds = bounds.with(item.bounds);
        *count += 1;
    }
    let cost = |bins: &[(Bounds, usize)]| {
        let (bounds, count) =
            bins.iter().fold((Bounds::NOTHING, 0), |all, bin| (all.0.with(bin.0), all.1 + bin.1));

        bounds.surface() * count as f32
    };
    let first_right = (1..BINS).min_by(|a, b| {
        let [a, b] = [a, b].map(|at| cost(&bins[..*at]) + cost(&bins[*at..]));

        a.total_cmp(&b)
    })?;
    let mut middle = 0;

    for at in 0..items.len() {
        if bin_of(&items[at]) < first_right {
            items.swap(at, middle);
            middle += 1;
        }
    }

    (middle > 0 && middle < items.len()).then_some(middle)
}

fn meets_box(node: &BvhNode, from: Vec3, inverse: Vec3, nearest: f32) -> bool {
    let (a, b) = ((node.least - from) * inverse, (node.greatest - from) * inverse);
    let (enter, leave) = (a.min(b).max_element(), a.max(b).min_element());

    leave >= enter.max(0.0) && enter < nearest
}

/// Möller and Trumbore's.
fn meets_triangle([a, b, c]: &[Vec3; 3], from: Vec3, along: Vec3) -> Option<f32> {
    let (ab, ac) = (*b - *a, *c - *a);
    let across = along.cross(ac);
    let scale = 1.0 / ab.dot(across);
    let to = from - *a;
    let u = to.dot(across) * scale;
    let around = to.cross(ab);
    let v = along.dot(around) * scale;
    let distance = ac.dot(around) * scale;

    (scale.is_finite() && u >= 0.0 && v >= 0.0 && u + v <= 1.0 && distance > 0.0).then_some(distance)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Small triangles all about, the same each time.
    fn cloud() -> Vec<[Vec3; 3]> {
        let mut seed = 1u32;
        let mut next = move || {
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            (seed >> 8) as f32 / (1 << 24) as f32
        };

        (0..2_000)
            .map(|_| {
                let place = Vec3::new(next(), next(), next()) * 10.0;

                std::array::from_fn(|_| place + Vec3::new(next(), next(), next()))
            })
            .collect()
    }

    #[test]
    fn finds_what_trying_every_triangle_finds() {
        let triangles = cloud();
        let bvh = Bvh::new(&triangles);

        for at in 0..200 {
            let from = Vec3::new(-1.0, at as f32 * 0.05, 5.0);
            let along = Vec3::new(1.0, 0.1, (at % 7) as f32 * 0.1 - 0.3).normalize();
            let nearest = triangles
                .iter()
                .filter_map(|triangle| meets_triangle(triangle, from, along))
                .min_by(f32::total_cmp);

            let hit = bvh.trace(from, along, f32::INFINITY);

            assert_eq!(hit.map(|hit| hit.distance), nearest);
            assert_eq!(bvh.is_blocked(from, along, |_| true), nearest.is_some());
            // All that it met left out, one after the other
            let met = |triangle: u32| meets_triangle(&triangles[triangle as usize], from, along).is_some();
            assert!(!bvh.is_blocked(from, along, |triangle| !met(triangle)));
        }
    }

    #[test]
    fn holds_every_triangle_once_in_small_leaves() {
        let triangles = cloud();
        let mut order = Bvh::new(&triangles).order;

        order.sort_unstable();
        assert!(order.iter().copied().eq(0..triangles.len() as u32));
        assert!(Bvh::new(&triangles).nodes.iter().all(|node| node.count as usize <= LEAF_TRIANGLES));
    }

    #[test]
    fn takes_nothing_at_all() {
        assert_eq!(Bvh::new(&[]).trace(Vec3::ZERO, Vec3::X, f32::INFINITY), None);
        assert!(!Bvh::new(&[]).is_blocked(Vec3::ZERO, Vec3::X, |_| true));
    }
}
