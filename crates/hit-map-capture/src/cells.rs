//! Triangles into cells. A cell has a surface when one of the three lines through its
//! middle, from side to side, crosses it: no walk from cell to cell gets through such a
//! surface, and none is thicker than it has to be (Laine, 2013).
use glam::{DVec3, Vec3};

/// Of a cell's sides: how far past a triangle's edge still counts, so that no line slips
/// between two triangles.
const SEAM: f64 = 1e-6;

/// Where cells are.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Grid {
    pub least: Vec3,
    pub cell: f32,
    /// Cells along each axis
    pub size: [usize; 3],
}

impl Grid {
    fn index(&self, [x, y, z]: [usize; 3]) -> usize {
        (z * self.size[1] + y) * self.size[0] + x
    }

    pub fn middle(&self, at: [usize; 3]) -> Vec3 {
        self.least + (Vec3::from(at.map(|at| at as f32)) + 0.5) * self.cell
    }
}

/// What is in each cell.
pub struct Cells {
    pub grid: Grid,
    /// How far from the cell's middle a surface is, in cells, and the part it is of
    nearest: Vec<Option<(f32, u8)>>,
}

impl Cells {
    pub fn new(grid: Grid) -> Self {
        Self { grid, nearest: vec![None; grid.size.iter().product()] }
    }

    pub fn part(&self, at: [usize; 3]) -> Option<u8> {
        self.nearest[self.grid.index(at)].map(|(_, part)| part)
    }

    /// Puts a triangle into the cells it crosses, each with the part `part_at` says of
    /// its middle. Where several cross a cell, the nearest to its middle has it.
    pub fn add_triangle(&mut self, corners: [Vec3; 3], part_at: impl Fn(Vec3) -> u8) {
        let least = self.grid.least.as_dvec3();
        let corners = corners.map(|corner| (corner.as_dvec3() - least) / f64::from(self.grid.cell));

        for axis in 0..3 {
            self.add_crossings(corners, axis, &part_at);
        }
    }

    /// The cells whose lines along one axis cross a triangle.
    fn add_crossings(&mut self, corners: [DVec3; 3], axis: usize, part_at: &impl Fn(Vec3) -> u8) {
        let [across, up] = [(axis + 1) % 3, (axis + 2) % 3];
        let flat = corners.map(|corner| [corner[across], corner[up]]);
        let edges = [1, 2, 0].map(|at: usize| {
            let (from, to) = (flat[at], flat[(at + 1) % 3]);

            [to[0] - from[0], to[1] - from[1]]
        });
        let twice = edges[0][0] * edges[1][1] - edges[0][1] * edges[1][0];

        // Edge on: the lines along the other axes find it
        if twice.abs() < 1e-12 {
            return;
        }
        let lines = |of: usize| {
            let places = flat.map(|corner| corner[of]);
            let least = places[0].min(places[1]).min(places[2]) - 0.5 - SEAM;
            let greatest = places[0].max(places[1]).max(places[2]) - 0.5 + SEAM;

            least.ceil().max(0.0) as usize..(greatest.floor() + 1.0).max(0.0) as usize
        };

        for row in lines(1) {
            for column in lines(0) {
                let line = [column as f64 + 0.5, row as f64 + 0.5];
                // Each corner's share, by the edge across from it
                let shares: [f64; 3] = std::array::from_fn(|corner| {
                    let from = flat[(corner + 1) % 3];

                    (edges[corner][0] * (line[1] - from[1]) - edges[corner][1] * (line[0] - from[0])) / twice
                });
                let seams = edges.map(|[x, y]| -SEAM * (x * x + y * y).sqrt() / twice.abs());

                if (0..3).any(|corner| shares[corner] < seams[corner]) {
                    continue;
                }
                let depth: f64 = (0..3).map(|corner| shares[corner] * corners[corner][axis]).sum();
                let mut at = [0; 3];

                (at[axis], at[across], at[up]) = (depth.max(0.0) as usize, column, row);
                self.keep(at, (depth - depth.floor() - 0.5).abs() as f32, part_at);
            }
        }
    }

    fn keep(&mut self, at: [usize; 3], distance: f32, part_at: &impl Fn(Vec3) -> u8) {
        if (0..3).any(|axis| at[axis] >= self.grid.size[axis]) {
            return;
        }
        let part = part_at(self.grid.middle(at));
        let kept = &mut self.nearest[self.grid.index(at)];

        if kept.is_none_or(|kept| (distance, part) < kept) {
            *kept = Some((distance, part));
        }
    }

    /// Fills the cells of a box that have nothing yet.
    pub fn fill(&mut self, least: Vec3, greatest: Vec3, part: u8) {
        let cell = |place: Vec3| ((place - self.grid.least) / self.grid.cell - 0.5).ceil().max(Vec3::ZERO);
        let (from, to) = (cell(least).as_usizevec3(), cell(greatest).as_usizevec3());

        for z in from.z..to.z.min(self.grid.size[2]) {
            for y in from.y..to.y.min(self.grid.size[1]) {
                for x in from.x..to.x.min(self.grid.size[0]) {
                    let index = self.grid.index([x, y, z]);

                    self.nearest[index].get_or_insert((f32::INFINITY, part));
                }
            }
        }
    }
}
