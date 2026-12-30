//! An aircraft seen from far off, drawn on the CPU as a picture of what is nearest.
use glam::{Vec2, Vec3};

/// The axes of who looks: `right` and `up` across the picture, `toward` out of it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Axes {
    pub right: Vec3,
    pub up: Vec3,
    pub toward: Vec3,
}

impl Axes {
    /// Of who is far off in the direction `toward`, which has a length of 1.
    pub fn new(toward: Vec3) -> Self {
        let (right, up) = toward.any_orthonormal_pair();

        Self { right, up, toward }
    }

    pub fn flat(&self, point: Vec3) -> Vec2 {
        Vec2::new(point.dot(self.right), point.dot(self.up))
    }

    /// Where a point is in the picture, and how near.
    pub fn project(&self, point: Vec3) -> Vec3 {
        self.flat(point).extend(point.dot(self.toward))
    }
}

/// A picture, whose memory is kept from one view to the next. Each cell has the value of
/// the nearest triangle drawn over its middle.
pub struct Picture<T> {
    cell_meters: f32,
    width: usize,
    height: usize,
    origin: Vec2,
    nearest: Vec<f32>,
    values: Vec<T>,
}

impl<T: Copy> Picture<T> {
    pub fn new(cell_meters: f32) -> Self {
        Self { cell_meters, width: 0, height: 0, origin: Vec2::ZERO, nearest: Vec::new(), values: Vec::new() }
    }

    /// Begins an empty picture around some projected points. `shift` moves it by a part of
    /// a cell, from 0 to 1 each way.
    pub fn clear(&mut self, points: impl Iterator<Item = Vec3>, shift: Vec2, nothing: T) {
        let (least, greatest) = points.fold((Vec3::INFINITY, Vec3::NEG_INFINITY), |(least, greatest), at| {
            (least.min(at), greatest.max(at))
        });
        let (least, greatest) = (least.truncate(), greatest.truncate());

        self.origin = least - (shift + 1.0) * self.cell_meters;
        let size = ((greatest - self.origin) / self.cell_meters).ceil() + 1.0;

        (self.width, self.height) = (size.x as usize, size.y as usize);
        self.nearest.clear();
        self.nearest.resize(self.width * self.height, f32::NEG_INFINITY);
        self.values.clear();
        self.values.resize(self.width * self.height, nothing);
    }

    /// Draws a projected triangle.
    pub fn draw(&mut self, corners: [Vec3; 3], value: T) {
        let [a, b, c] = corners
            .map(|corner| ((corner.truncate() - self.origin) / self.cell_meters - 0.5).extend(corner.z));
        let (least, greatest) = (a.min(b).min(c), a.max(b).max(c));
        let columns = above(least.x)..greatest.x as usize + 1;
        let rows = above(least.y)..greatest.y as usize + 1;

        // Most triangles of a detailed model lie between the middles of the cells
        if columns.is_empty() || rows.is_empty() {
            return;
        }
        let (ab, ac) = (b - a, c - a);
        let twice = ab.x * ac.y - ab.y * ac.x;

        if twice.abs() < 1e-9 {
            return;
        }
        let (u_x, u_y) = (ac.y / twice, -ac.x / twice);
        let (v_x, v_y) = (-ab.y / twice, ab.x / twice);

        for row in rows {
            for column in columns.clone() {
                let (x, y) = (column as f32 - a.x, row as f32 - a.y);
                let (u, v) = (x * u_x + y * u_y, x * v_x + y * v_y);

                if u < 0.0 || v < 0.0 || u + v > 1.0 {
                    continue;
                }
                let depth = a.z + u * ab.z + v * ac.z;
                let cell = row * self.width + column;

                if depth > self.nearest[cell] {
                    self.nearest[cell] = depth;
                    self.values[cell] = value;
                }
            }
        }
    }

    /// Each cell's value, or `clear`'s where there is nothing.
    pub fn values(&self) -> &[T] {
        &self.values
    }

    /// How near the nearest surface is at a place, or infinitely far.
    pub fn nearest_at(&self, place: Vec2) -> f32 {
        let at = (place - self.origin) / self.cell_meters;

        if at.x < 0.0 || at.y < 0.0 || at.x as usize >= self.width || at.y as usize >= self.height {
            return f32::NEG_INFINITY;
        }

        self.nearest[at.y as usize * self.width + at.x as usize]
    }
}

/// The whole number that a place in the picture is at or before. `f32::ceil` is a call
/// into a library on a plain x86-64, and took most of the time.
fn above(place: f32) -> usize {
    let before = place as usize;

    before + usize::from((before as f32) < place)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_the_nearest_whatever_the_order() {
        let axes = Axes::new(Vec3::new(0.2, 0.3, 0.9).normalize());
        let triangle = |near: f32| {
            [Vec3::ZERO, axes.right, axes.up].map(|corner| axes.project(corner + axes.toward * near))
        };
        let mut picture = Picture::new(0.01);
        let mut seen = |order: [(f32, u8); 2]| {
            picture.clear(triangle(0.0).into_iter(), Vec2::splat(0.5), 0);
            for (near, value) in order {
                picture.draw(triangle(near), value);
            }

            [0, 1, 2].map(|value| picture.values().iter().filter(|seen| **seen == value).count())
        };
        // Half a square metre, in cells of a square centimetre, give or take those on the rim
        for order in [[(1.0, 1), (2.0, 2)], [(2.0, 2), (1.0, 1)]] {
            let [_, far, near] = seen(order);

            assert!(far < 100 && near.abs_diff(5_000) < 100, "{far} {near}");
        }
    }
}
