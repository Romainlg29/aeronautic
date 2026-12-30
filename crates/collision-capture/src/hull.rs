//! The convex hull of points: quickhull, the furthest point first, so that it can stop as
//! soon as it is close enough or has corners enough.
use glam::DVec3;
use std::collections::HashMap;

/// Closer to a face than this share of the hull's size, a point is on it.
const ON_FACE: f64 = 1e-9;

/// A convex hull: its corners, and its triangles counterclockwise from outside.
#[derive(Clone, Debug, Default)]
pub struct Hull {
    pub vertices: Vec<DVec3>,
    pub triangles: Vec<[usize; 3]>,
}

/// How far a hull is worked out.
#[derive(Clone, Copy, Debug)]
pub struct Limits {
    /// About the furthest that a point may be left outside: faces raised later may leave it
    /// a little more
    pub tolerance_meters: f64,
    pub most_vertices: usize,
}

#[derive(Clone)]
struct Face {
    corners: [usize; 3],
    /// The faces across the edges from each corner to the next
    beside: [usize; 3],
    is_gone: bool,
    normal: DVec3,
    /// Of its plane, along the normal
    offset: f64,
    /// The points that are outside of it, and how far the furthest is
    outside: Vec<usize>,
    furthest: (f64, usize),
}

impl Face {
    fn new(points: &[DVec3], corners: [usize; 3]) -> Self {
        let [a, b, c] = corners.map(|corner| points[corner]);
        let normal = (b - a).cross(c - a).normalize_or_zero();

        Self {
            corners,
            beside: [0; 3],
            is_gone: false,
            normal,
            offset: normal.dot(a),
            outside: Vec::new(),
            furthest: (0.0, 0),
        }
    }

    fn distance(&self, point: DVec3) -> f64 {
        self.normal.dot(point) - self.offset
    }

    fn take(&mut self, point: usize, distance: f64) {
        self.outside.push(point);

        if distance > self.furthest.0 {
            self.furthest = (distance, point);
        }
    }
}

/// The one that is furthest by some measure, if it is any distance away.
fn furthest(points: &[DVec3], least: f64, far: impl Fn(DVec3) -> f64) -> Option<usize> {
    let (index, distance) = points
        .iter()
        .enumerate()
        .map(|(index, point)| (index, far(*point)))
        .max_by(|one, two| one.1.total_cmp(&two.1))?;

    (distance > least).then_some(index)
}

/// Four points that are not in a plane, as far apart as is easily found.
fn first_corners(points: &[DVec3], least: f64) -> Option<[usize; 4]> {
    let start = *points.first()?;
    let a = furthest(points, least, |point| point.distance(start))?;
    let b = furthest(points, least, |point| point.distance(points[a]))?;
    let along = (points[b] - points[a]).normalize();
    let c = furthest(points, least, |point| (point - points[a]).cross(along).length())?;
    let normal = along.cross(points[c] - points[a]).normalize();
    let d = furthest(points, least, |point| (point - points[a]).dot(normal).abs())?;

    // The fourth is behind the first three
    if (points[d] - points[a]).dot(normal) > 0.0 { Some([a, c, b, d]) } else { Some([a, b, c, d]) }
}

/// Gives each point to the face that it is the furthest outside of. The rest are inside.
fn hand_out(points: &[DVec3], given: impl Iterator<Item = usize>, faces: &mut [Face], on_face: f64) {
    for point in given {
        let mut best = (on_face, None);

        for (index, face) in faces.iter().enumerate() {
            let distance = face.distance(points[point]);

            if distance > best.0 {
                best = (distance, Some(index));
            }
        }
        if let (distance, Some(face)) = best {
            faces[face].take(point, distance);
        }
    }
}

/// An edge round what a new corner sees, and the face that stays on its other side.
struct Rim {
    from: usize,
    to: usize,
    beyond: usize,
}

/// Takes away the faces that a new corner is in front of, which are all joined to the
/// first, and says what is round them and which points they had.
fn take_seen(faces: &mut [Face], first: usize, corner: DVec3, on_face: f64) -> (Vec<Rim>, Vec<usize>) {
    let mut ahead = vec![first];
    let (mut rims, mut left) = (Vec::new(), Vec::new());
    let mut seen = Vec::new();

    faces[first].is_gone = true;

    while let Some(face) = ahead.pop() {
        seen.push(face);
        left.append(&mut faces[face].outside);

        for beyond in faces[face].beside {
            if !faces[beyond].is_gone && faces[beyond].distance(corner) > on_face {
                faces[beyond].is_gone = true;
                ahead.push(beyond);
            }
        }
    }

    for face in seen {
        for (edge, beyond) in faces[face].beside.into_iter().enumerate() {
            if !faces[beyond].is_gone {
                let [from, to] = [edge, (edge + 1) % 3].map(|at| faces[face].corners[at]);

                rims.push(Rim { from, to, beyond });
            }
        }
    }

    (rims, left)
}

/// Joins what is round the faces taken away to the new corner.
fn raise(points: &[DVec3], faces: &mut Vec<Face>, first: usize, corner: usize, on_face: f64) {
    let (rims, left) = take_seen(faces, first, points[corner], on_face);
    let start = faces.len();
    let mut raised: Vec<Face> =
        rims.iter().map(|rim| Face::new(points, [rim.from, rim.to, corner])).collect();

    for (index, rim) in rims.iter().enumerate() {
        let beyond = &mut faces[rim.beyond];

        if let Some(edge) = (0..3).find(|edge| beyond.corners[*edge] == rim.to) {
            beyond.beside[edge] = start + index;
        }
        raised[index].beside[0] = rim.beyond;

        if let Some(next) = rims.iter().position(|other| other.from == rim.to) {
            raised[index].beside[1] = start + next;
            raised[next].beside[2] = start + index;
        }
    }

    hand_out(points, left.into_iter().filter(|point| *point != corner), &mut raised, on_face);
    faces.append(&mut raised);
}

impl Hull {
    /// The hull of some points, or `None` if they are all in one plane.
    pub fn new(points: &[DVec3], limits: Limits) -> Option<Self> {
        let size = points
            .iter()
            .fold((DVec3::INFINITY, DVec3::NEG_INFINITY), |(low, high), at| (low.min(*at), high.max(*at)));
        let on_face = (size.1 - size.0).max_element().max(1e-6) * ON_FACE;
        let [a, b, c, d] = first_corners(points, on_face * 10.0)?;
        let mut faces =
            [[a, b, c], [a, d, b], [b, d, c], [c, d, a]].map(|corners| Face::new(points, corners)).to_vec();

        for (face, beside) in faces.iter_mut().zip([[1, 2, 3], [3, 2, 0], [1, 3, 0], [2, 1, 0]]) {
            face.beside = beside;
        }

        hand_out(points, 0..points.len(), &mut faces, on_face);

        for _ in 4..limits.most_vertices {
            let mut first = 0;
            let mut furthest = (limits.tolerance_meters.max(on_face), None);

            for (index, face) in faces.iter().enumerate().filter(|(_, face)| !face.is_gone) {
                if face.furthest.0 > furthest.0 {
                    first = index;
                    furthest = (face.furthest.0, Some(face.furthest.1));
                }
            }

            let Some(corner) = furthest.1 else { break };

            raise(points, &mut faces, first, corner, on_face);
        }

        Some(Self::of_faces(points, &faces))
    }

    fn of_faces(points: &[DVec3], faces: &[Face]) -> Self {
        let mut places = HashMap::new();
        let mut hull = Self::default();

        for face in faces.iter().filter(|face| !face.is_gone) {
            hull.triangles.push(face.corners.map(|corner| {
                *places.entry(corner).or_insert_with(|| {
                    hull.vertices.push(points[corner]);
                    hull.vertices.len() - 1
                })
            }));
        }

        hull
    }

    pub fn volume(&self) -> f64 {
        let Some(&middle) = self.vertices.first() else { return 0.0 };
        let six = |triangle: &[usize; 3]| {
            let [a, b, c] = triangle.map(|corner| self.vertices[corner] - middle);

            a.dot(b.cross(c))
        };

        self.triangles.iter().map(six).sum::<f64>() / 6.0
    }

    /// How far out of the hull a point is, or less than 0 inside of it.
    pub fn distance(&self, point: DVec3) -> f64 {
        self.triangles
            .iter()
            .map(|triangle| {
                let [a, b, c] = triangle.map(|corner| self.vertices[corner]);

                (b - a).cross(c - a).normalize_or_zero().dot(point - a)
            })
            .fold(f64::NEG_INFINITY, f64::max)
    }

    /// Its mirror image, on the other side of the aircraft.
    pub fn mirrored(&self) -> Self {
        Self {
            vertices: self.vertices.iter().map(|at| mirror(*at)).collect(),
            triangles: self.triangles.iter().map(|[a, b, c]| [*a, *c, *b]).collect(),
        }
    }
}

/// A place on the other side of the aircraft.
pub fn mirror(at: DVec3) -> DVec3 {
    DVec3::new(-at.x, at.y, at.z)
}

#[cfg(test)]
mod tests {
    use super::*;

    const EXACT: Limits = Limits { tolerance_meters: 0.0, most_vertices: 10_000 };

    fn ball(count: usize) -> Vec<DVec3> {
        (0..count)
            .map(|index| {
                let up = 1.0 - 2.0 * (index as f64 + 0.5) / count as f64;
                let (sine, cosine) = (index as f64 * 2.399_963).sin_cos();
                let out = (1.0 - up * up).sqrt();

                DVec3::new(out * cosine, up, out * sine)
            })
            .collect()
    }

    /// Each edge once each way: closed, and nothing over anything.
    fn is_closed(hull: &Hull) -> bool {
        let edges: Vec<_> =
            hull.triangles.iter().flat_map(|[a, b, c]| [(*a, *b), (*b, *c), (*c, *a)]).collect();

        edges.iter().all(|(from, to)| edges.iter().filter(|edge| **edge == (*to, *from)).count() == 1)
    }

    #[test]
    fn wraps_a_box_full_of_points() {
        let grid: Vec<DVec3> = (0..1000)
            .map(|at| DVec3::new((at % 10) as f64, (at / 10 % 10) as f64, (at / 100) as f64))
            .collect();
        let hull = Hull::new(&grid, EXACT).unwrap();

        assert!((hull.volume() - 729.0).abs() < 1e-6, "{}", hull.volume());
        assert_eq!(hull.vertices.len(), 8);
        assert!(is_closed(&hull));
        assert!((hull.mirrored().volume() - 729.0).abs() < 1e-6);
    }

    #[test]
    fn leaves_nothing_outside_a_ball() {
        let points = ball(3000);
        let hull = Hull::new(&points, EXACT).unwrap();

        assert_eq!(hull.vertices.len(), 3000);
        assert!(is_closed(&hull));
        assert!(points.iter().all(|point| hull.distance(*point) < 1e-9));
        assert!((hull.volume() / (4.0 / 3.0 * std::f64::consts::PI) - 1.0).abs() < 0.005);
    }

    #[test]
    fn stops_where_it_is_close_enough() {
        let points = ball(3000);
        let hull = Hull::new(&points, Limits { tolerance_meters: 0.05, most_vertices: 1000 }).unwrap();
        let most = points.iter().map(|point| hull.distance(*point)).fold(0.0, f64::max);

        assert!(hull.vertices.len() < 100, "{}", hull.vertices.len());
        assert!(most <= 0.055, "{most}");
        assert_eq!(Hull::new(&points, Limits { most_vertices: 20, ..EXACT }).unwrap().vertices.len(), 20);
    }

    #[test]
    fn says_when_there_is_no_volume() {
        assert!(Hull::new(&[], EXACT).is_none());
        assert!(Hull::new(&[DVec3::ONE; 5], EXACT).is_none());
        assert!(Hull::new(&ball(100).iter().map(|at| at.with_y(2.0)).collect::<Vec<_>>(), EXACT).is_none());
    }
}
