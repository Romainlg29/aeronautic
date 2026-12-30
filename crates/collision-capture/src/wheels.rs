//! The wheels of an aircraft that stands on them, by their names and their round shape.
use aeronautic_airframe::{Mesh, Model, matches};
use aeronautic_collision_shape::Wheel;
use aeronautic_flight_capture::{Triangle, own_axes};
use glam::DVec3;
use std::collections::HashMap;

/// Corners closer than this are the same.
const WELD_METERS: f64 = 1e-4;
/// A wheel is as high as it is long, to this share.
const ROUND: f64 = 0.15;
/// Wheels whose middles are closer than this many diameters are on one bogie.
const BOGIE_DIAMETERS: f64 = 1.4;
/// Named after a wheel, and not one.
const NO_WHEELS: [&str; 10] =
    ["well", "bay", "door", "steer", "hit", "lever", "cover", "fairing", "handle", "ckpt"];

#[derive(Clone, Copy)]
struct Box3 {
    low: DVec3,
    high: DVec3,
}

impl Box3 {
    fn round(points: impl Iterator<Item = DVec3>) -> Self {
        let nothing = Self { low: DVec3::INFINITY, high: DVec3::NEG_INFINITY };

        points.fold(nothing, |all, at| Self { low: all.low.min(at), high: all.high.max(at) })
    }

    fn with(self, other: Self) -> Self {
        Self { low: self.low.min(other.low), high: self.high.max(other.high) }
    }

    fn meets(self, other: Self) -> bool {
        self.low.cmple(other.high).all() && other.low.cmple(self.high).all()
    }

    fn middle(self) -> DVec3 {
        (self.low + self.high) / 2.0
    }

    fn size(self) -> DVec3 {
        self.high - self.low
    }
}

/// The triangles of the wheels: of the nodes with one of these patterns or, with none, of
/// those called after a tire, or else after a wheel.
pub fn wheel_triangles(model: &Model, mesh: &Mesh, patterns: &[String]) -> Vec<Triangle> {
    let triangles = own_axes(mesh);
    let of = |is_wheel: &dyn Fn(&str) -> bool| -> Vec<Triangle> {
        let nodes: Vec<bool> = (0..model.nodes.len()).map(|node| model.lineage(node).any(is_wheel)).collect();

        mesh.triangles
            .iter()
            .zip(&triangles)
            .filter(|(triangle, _)| nodes[triangle.node as usize])
            .map(|(_, corners)| *corners)
            .collect()
    };
    let called = |words: &'static [&'static str]| {
        move |name: &str| {
            let name = name.to_lowercase();

            words.iter().any(|word| name.contains(word)) && !NO_WHEELS.iter().any(|word| name.contains(word))
        }
    };

    if !patterns.is_empty() {
        return of(&|name| patterns.iter().any(|pattern| matches(pattern, name)));
    }

    let tires = of(&called(&["tire", "tyre"]));

    if tires.is_empty() { of(&called(&["wheel"])) } else { tires }
}

/// The first of those that something is joined to.
fn root(joined: &mut [usize], mut at: usize) -> usize {
    while joined[at] != at {
        joined[at] = joined[joined[at]];
        at = joined[at];
    }

    at
}

/// Puts together what `is_joined` says belongs together, however far that goes.
fn groups<T: Copy>(items: &[T], is_joined: impl Fn(T, T) -> bool) -> Vec<Vec<T>> {
    let mut joined: Vec<usize> = (0..items.len()).collect();

    for two in 0..items.len() {
        for one in 0..two {
            if is_joined(items[one], items[two]) {
                let (from, to) = (root(&mut joined, two), root(&mut joined, one));

                joined[from] = to;
            }
        }
    }

    let mut groups = vec![Vec::new(); items.len()];

    for (index, item) in items.iter().enumerate() {
        groups[root(&mut joined, index)].push(*item);
    }

    groups.retain(|group| !group.is_empty());

    groups
}

/// The box of each piece of a skin that hangs together.
fn boxes(triangles: &[Triangle]) -> Vec<Box3> {
    let mut places = HashMap::new();
    let mut joined: Vec<usize> = Vec::new();
    let corners: Vec<[usize; 3]> = triangles
        .iter()
        .map(|triangle| {
            let ids = triangle.map(|corner| {
                *places.entry((corner / WELD_METERS).round().as_i64vec3()).or_insert_with(|| {
                    joined.push(joined.len());
                    joined.len() - 1
                })
            });

            for id in &ids[1..] {
                let (from, to) = (root(&mut joined, *id), root(&mut joined, ids[0]));

                joined[from] = to;
            }

            ids
        })
        .collect();
    let mut boxes: HashMap<usize, Box3> = HashMap::new();

    for (triangle, ids) in triangles.iter().zip(&corners) {
        let own = Box3::round(triangle.iter().copied());

        boxes.entry(root(&mut joined, ids[0])).and_modify(|all| *all = all.with(own)).or_insert(own);
    }

    let mut boxes: Vec<Box3> = boxes.into_values().collect();

    // As a map has them in no order
    boxes.sort_by(|one, two| {
        let [one, two] = [one, two].map(|each| [each.low.z, each.low.x, each.low.y, each.high.y]);

        one.partial_cmp(&two).unwrap_or(std::cmp::Ordering::Equal)
    });

    boxes
}

fn around(boxes: &[Box3]) -> Box3 {
    boxes.iter().copied().reduce(Box3::with).expect("a group has something in it")
}

/// The wheels among some triangles, those of a bogie as one, from the nose aft.
pub fn find_wheels(triangles: &[Triangle]) -> Vec<Wheel> {
    let mut wheels = boxes(triangles);

    // A tread, a rim and a hub are in each other's way until each wheel is one
    loop {
        let before = wheels.len();

        wheels = groups(&wheels, Box3::meets).iter().map(|group| around(group)).collect();
        if wheels.len() == before {
            break;
        }
    }

    wheels.retain(|each| {
        let size = each.size();

        size.y > 0.0 && (size.y - size.z).abs() < ROUND * size.y.max(size.z) && size.x < size.y * 1.5
    });

    let mut wheels: Vec<Wheel> = groups(&wheels, |one, two| {
        one.middle().distance(two.middle()) < BOGIE_DIAMETERS * one.size().y.max(two.size().y)
    })
    .iter()
    .map(|bogie| {
        let radius = bogie.iter().map(|wheel| wheel.size().y / 2.0).fold(0.0, f64::max);
        let all = around(bogie);

        Wheel {
            at_meters: all.middle().with_y(all.low.y + radius).as_vec3().to_array(),
            radius_meters: radius as f32,
            width_meters: all.size().x as f32,
            tires: bogie.len() as u16,
        }
    })
    .collect();

    wheels.sort_by(|one, two| {
        one.at_meters[2].total_cmp(&two.at_meters[2]).then(one.at_meters[0].total_cmp(&two.at_meters[0]))
    });

    wheels
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A wheel as a tube without ends, as many are modelled.
    fn tire(x: f64, z: f64, radius: f64) -> Vec<Triangle> {
        let rim = |step: usize, side: f64| {
            let (sine, cosine) = (step as f64 * std::f64::consts::TAU / 32.0).sin_cos();

            DVec3::new(x + side * 0.15, radius * sine - 2.0, z + radius * cosine)
        };

        (0..32)
            .flat_map(|step| {
                let [a, b, c, d] = [rim(step, -1.0), rim(step + 1, -1.0), rim(step + 1, 1.0), rim(step, 1.0)];

                [[a, b, c], [a, c, d]]
            })
            .collect()
    }

    #[test]
    fn finds_three_legs_in_one_mesh() {
        let mesh = [tire(0.0, -6.0, 0.3), tire(-2.0, 1.0, 0.5), tire(2.0, 1.0, 0.5)].concat();
        let wheels = find_wheels(&mesh);

        assert_eq!(wheels.len(), 3);
        assert!((wheels[0].radius_meters - 0.3).abs() < 1e-3);
        assert_eq!(wheels[2].at_meters, [2.0, -2.0, 1.0]);
        assert_eq!(wheels[2].tires, 1);
    }

    #[test]
    fn takes_a_bogie_as_one_wheel() {
        let bogie = |x: f64| {
            [(-0.5, -0.8), (0.5, -0.8), (-0.5, 0.8), (0.5, 0.8)]
                .map(|(dx, dz)| tire(x + dx, dz, 0.6))
                .concat()
        };
        let wheels = find_wheels(&[bogie(-4.0), bogie(4.0), tire(0.0, -20.0, 0.5)].concat());

        assert_eq!(wheels.iter().map(|wheel| wheel.tires).collect::<Vec<_>>(), [1, 4, 4]);
        assert!((wheels[2].at_meters[0] - 4.0).abs() < 1e-6);
        assert!((wheels[2].width_meters - 1.3).abs() < 1e-6);
    }

    #[test]
    fn has_a_rim_and_what_is_no_wheel_told_apart() {
        let fork: Vec<Triangle> =
            tire(2.0, 1.0, 0.5).iter().map(|part| part.map(|at| at * DVec3::new(1.0, 3.0, 1.0))).collect();

        assert_eq!(find_wheels(&[tire(2.0, 1.0, 0.5), tire(2.0, 1.0, 0.3)].concat()).len(), 1);
        assert!(find_wheels(&fork).is_empty());
    }
}
