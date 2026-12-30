//! The file, little endian:
//!
//! | Bytes    | What                                                                 |
//! | -------- | -------------------------------------------------------------------- |
//! | 4        | `AHIT`                                                               |
//! | 4        | Version, 1                                                           |
//! | 4        | The file's length                                                    |
//! | 4        | A cell's side                                                        |
//! | 12       | The grid's least corner                                              |
//! | 6        | Bricks of 4 × 4 × 4 cells along x, y and z                           |
//! | 1        | Parts                                                                |
//! | 1        | States                                                               |
//! | 4        | Bricks that have something in them                                   |
//! | 4        | Cells that have something in them                                    |
//! | 24 each  | Parts: a name                                                        |
//! | 24 each  | States: a name                                                       |
//! | 12 each  | Bricks: a bit for each cell, x first and then y, and its first cell  |
//! | 2 each   | By state, z, y and x: a brick's number from 1, or 0 for an empty one |
//! | 1 each   | Cells: a part's number, in the order of their bricks' bits           |
use crate::BRICK_CELLS;
use crate::encode::NAME_BYTES;
use std::fmt;

pub(crate) const MAGIC: [u8; 4] = *b"AHIT";
pub(crate) const VERSION: u32 = 1;
pub(crate) const HEADER_BYTES: usize = 44;
pub(crate) const BRICK_BYTES: usize = 12;

/// Why bytes are not a file that this version reads.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ParseError {
    NotHitMap,
    /// Of another version: capture it anew, or update this crate
    Version(u32),
    /// Cut short, or written by something else
    Damaged,
}

impl fmt::Display for ParseError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotHitMap => formatter.write_str("not a .hitmap file"),
            Self::Version(version) => write!(
                formatter,
                "a .hitmap file of version {version}, and this reads {VERSION}: capture it anew"
            ),
            Self::Damaged => formatter.write_str("the .hitmap file is damaged: capture it anew"),
        }
    }
}

impl std::error::Error for ParseError {}

/// A `.hitmap` file, read where it lies.
#[derive(Clone, Copy, Debug)]
pub struct HitMap<'a> {
    pub(crate) cell: f64,
    pub(crate) least: [f64; 3],
    /// Bricks along each axis
    pub(crate) size: [usize; 3],
    parts: &'a [[u8; NAME_BYTES]],
    states: &'a [[u8; NAME_BYTES]],
    bricks: &'a [[u8; BRICK_BYTES]],
    grids: &'a [[u8; 2]],
    cells: &'a [u8],
}

/// Takes so many pieces of `SIZE` bytes off the front of what is left.
fn take<'a, const SIZE: usize>(rest: &mut &'a [u8], count: usize) -> Result<&'a [[u8; SIZE]], ParseError> {
    let bytes = count.checked_mul(SIZE).ok_or(ParseError::Damaged)?;
    let (taken, after) = rest.split_at_checked(bytes).ok_or(ParseError::Damaged)?;

    *rest = after;
    Ok(taken.as_chunks().0)
}

fn word(bytes: &[u8], at: usize) -> u32 {
    u32::from_le_bytes([bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]])
}

impl<'a> HitMap<'a> {
    /// Checks the whole file, so that no lookup can fail later.
    pub fn parse(bytes: &'a [u8]) -> Result<Self, ParseError> {
        if !bytes.starts_with(&MAGIC) || bytes.len() < HEADER_BYTES {
            return Err(ParseError::NotHitMap);
        }
        let (header, mut rest) = bytes.split_at(HEADER_BYTES);
        let version = word(header, 4);

        if version != VERSION {
            return Err(ParseError::Version(version));
        }
        let float = |at| f64::from(f32::from_bits(word(header, at)));
        let size = [28, 30, 32].map(|at| usize::from(u16::from_le_bytes([header[at], header[at + 1]])));
        let states = usize::from(header[35]);
        let places = size.iter().try_fold(states, |all, along| all.checked_mul(*along));
        let map = Self {
            cell: float(12),
            least: [float(16), float(20), float(24)],
            size,
            parts: take(&mut rest, usize::from(header[34]))?,
            states: take(&mut rest, states)?,
            bricks: take(&mut rest, word(header, 36) as usize)?,
            grids: take(&mut rest, places.ok_or(ParseError::Damaged)?)?,
            cells: rest,
        };

        if word(header, 8) as usize == bytes.len()
            && word(header, 40) as usize == rest.len()
            && map.is_whole()
        {
            Ok(map)
        } else {
            Err(ParseError::Damaged)
        }
    }

    fn is_whole(&self) -> bool {
        let is_measured =
            self.cell > 0.0 && self.cell.is_finite() && self.least.iter().all(|at| at.is_finite());
        let has_bricks =
            self.grids.iter().all(|at| usize::from(u16::from_le_bytes(*at)) <= self.bricks.len());
        let has_cells = self.bricks.iter().all(|brick| {
            let count = word(brick, 0).count_ones() + word(brick, 4).count_ones();

            word(brick, 8).checked_add(count).is_some_and(|end| end as usize <= self.cells.len())
        });

        is_measured
            && has_bricks
            && has_cells
            && self.cells.iter().all(|at| usize::from(*at) < self.parts.len())
    }

    /// The side of a cell, and so about how far off a hit can be.
    pub fn cell_meters(&self) -> f64 {
        self.cell
    }

    /// The least and the greatest corner of what the file has, in the model's own frame.
    pub fn bounds(&self) -> ([f64; 3], [f64; 3]) {
        let side = BRICK_CELLS as f64 * self.cell;

        (self.least, std::array::from_fn(|axis| self.least[axis] + self.size[axis] as f64 * side))
    }

    /// The names of the parts, as `left wing`.
    pub fn parts(&self) -> impl ExactSizeIterator<Item = &'a str> + use<'a> {
        self.parts.iter().map(name)
    }

    /// The names of the aircraft's states, as `clean` or `gear down`.
    pub fn states(&self) -> impl ExactSizeIterator<Item = &'a str> + use<'a> {
        self.states.iter().map(name)
    }

    /// The number of a part, as in `Hit::part`. Ask once and keep it.
    pub fn part(&self, name: &str) -> Option<usize> {
        self.parts().position(|part| part == name)
    }

    /// The number of a state, for `trace`. Ask once and keep it.
    pub fn state(&self, name: &str) -> Option<usize> {
        self.states().position(|state| state == name)
    }

    /// # Panics
    /// When there is no such part.
    pub fn part_name(&self, part: usize) -> &'a str {
        name(&self.parts[part])
    }

    pub(crate) fn check_state(&self, state: usize) {
        assert!(state < self.states.len(), "no state {state}");
    }

    /// The bits of a brick's cells and the parts from its first on, or nothing where it
    /// is empty.
    #[inline]
    pub(crate) fn brick(&self, state: usize, [x, y, z]: [usize; 3]) -> Option<(u64, &'a [u8])> {
        let [along, up, across] = self.size;
        let number = u16::from_le_bytes(self.grids[((state * across + z) * up + y) * along + x]);
        let brick = &self.bricks[usize::from(number.checked_sub(1)?)];
        let bits = u64::from(word(brick, 0)) | (u64::from(word(brick, 4)) << 32);

        Some((bits, &self.cells[word(brick, 8) as usize..]))
    }
}

fn name(bytes: &[u8; NAME_BYTES]) -> &str {
    let end = bytes.iter().position(|byte| *byte == 0).unwrap_or(bytes.len());

    std::str::from_utf8(&bytes[..end]).unwrap_or_default()
}
