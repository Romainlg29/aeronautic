//! From an aircraft's states to the bytes of a `.hitmap` file.
use crate::cells::{Cells, Grid};
use crate::parts::Parts;
use aeronautic_airframe::{Error, Frame, Mesh, Model, Pose, Selection};
use aeronautic_hit_map::{BRICK_CELLS, Brick, Contents, encode};
use glam::Vec3;
use std::collections::HashMap;

/// The aircraft as it stands in one state.
pub struct Scene {
    pub name: String,
    pub mesh: Mesh,
    /// The parts that each node of its model can be of, the likeliest first
    pub parts: Vec<Vec<u8>>,
}

impl Scene {
    pub fn new(name: &str, model: &Model, pose: &Pose, selection: &Selection, parts: &Parts) -> Self {
        // Every axis where the model has it
        let frame = Frame { forward: Vec3::NEG_X, ..Frame::default() };

        Self {
            name: name.into(),
            mesh: model.mesh(pose, selection, &frame),
            parts: (0..model.nodes.len()).map(|node| parts.of_node(model, node)).collect(),
        }
    }

    fn cells(&self, grid: Grid, parts: &Parts) -> Cells {
        let mut cells = Cells::new(grid);

        for triangle in &self.mesh.triangles {
            let candidates = &self.parts[triangle.node as usize];

            cells.add_triangle(triangle.corners, |place| parts.at(candidates, place));
        }
        for (part, of) in parts.list.iter().enumerate() {
            for extent in &of.inside {
                cells.fill(extent.least.into(), extent.greatest.into(), part as u8);
            }
        }

        cells
    }
}

/// A grid of whole bricks around every state, its middle on theirs.
fn grid_around(scenes: &[Scene], cell: f32) -> Result<Grid, Error> {
    let (least, greatest) = scenes
        .iter()
        .map(|scene| scene.mesh.bounds())
        .fold((Vec3::INFINITY, Vec3::NEG_INFINITY), |all, (least, greatest)| {
            (all.0.min(least), all.1.max(greatest))
        });
    let brick = cell * BRICK_CELLS as f32;
    // A thousandth of a cell over, for what lies on a side
    let bricks = ((greatest - least + cell * 1e-3) / brick).ceil();

    if !(bricks.is_finite() && bricks.max_element() <= f32::from(u16::MAX)) {
        return Err(Error::new("nothing is left of the model, or it is too large for such cells"));
    }

    Ok(Grid {
        least: (least + greatest - bricks * brick) * 0.5,
        cell,
        size: bricks.to_array().map(|along| along as usize * BRICK_CELLS),
    })
}

fn brick_at(cells: &Cells, corner: [usize; 3]) -> Brick {
    let mut brick = Brick { bits: 0, parts: Vec::new() };

    for bit in 0..BRICK_CELLS.pow(3) {
        let at = [bit % 4, bit / 4 % 4, bit / 16];

        if let Some(part) = cells.part(std::array::from_fn(|axis| corner[axis] + at[axis])) {
            brick.bits |= 1 << bit;
            brick.parts.push(part);
        }
    }

    brick
}

/// Writes every state into one file. Bricks that are alike are kept once, so another
/// state only adds what it changes.
pub fn capture(scenes: &[Scene], parts: &Parts, cell: f32) -> Result<Vec<u8>, Error> {
    let grid = grid_around(scenes, cell)?;
    let size = grid.size.map(|cells| cells / BRICK_CELLS);
    let mut numbers: HashMap<Brick, u16> = HashMap::new();
    let mut bricks = Vec::new();
    let mut grids = Vec::new();

    for scene in scenes {
        let cells = scene.cells(grid, parts);

        for at in 0..size.iter().product() {
            let corner = [at % size[0], at / size[0] % size[1], at / size[0] / size[1]];
            let brick = brick_at(&cells, corner.map(|at| at * BRICK_CELLS));

            if brick.bits == 0 {
                grids.push(0);
                continue;
            }
            let number = match numbers.get(&brick) {
                Some(number) => *number,
                None => {
                    bricks.push(brick.clone());
                    let number = u16::try_from(bricks.len())
                        .map_err(|_| Error::new("too many cells for one file: pass a larger --cell"))?;

                    numbers.insert(brick, number);
                    number
                }
            };

            grids.push(number);
        }
    }
    let is_used = |part: usize| {
        bricks.iter().any(|brick: &Brick| brick.parts.iter().any(|at| usize::from(*at) == part))
    };
    // What no part names is last. Without any of it the file does not list it
    let count = parts.list.len() - usize::from(parts.has_added_rest() && !is_used(parts.list.len() - 1));
    let names: Vec<&str> = parts.list[..count].iter().map(|part| part.name.as_str()).collect();
    let states: Vec<&str> = scenes.iter().map(|scene| scene.name.as_str()).collect();

    Ok(encode(&Contents {
        cell: grid.cell,
        least: grid.least.into(),
        size,
        parts: &names,
        states: &states,
        bricks: &bricks,
        grids: &grids,
    }))
}
