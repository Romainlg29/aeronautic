use crate::parse::{HEADER_BYTES, MAGIC, VERSION};

/// The longest name of a part or a state.
pub const NAME_BYTES: usize = 24;

/// Cells of 4 × 4 × 4: which have something in them, x first and then y, and the part in
/// each of those.
#[derive(Clone, Debug, Eq, Hash, PartialEq)]
pub struct Brick {
    pub bits: u64,
    pub parts: Vec<u8>,
}

/// What a `.hitmap` file is made of.
pub struct Contents<'a> {
    pub cell: f32,
    /// The grid's least corner
    pub least: [f32; 3],
    /// Bricks along each axis
    pub size: [usize; 3],
    pub parts: &'a [&'a str],
    pub states: &'a [&'a str],
    pub bricks: &'a [Brick],
    /// By state, z, y and x: a brick's number from 1, or 0 for an empty one
    pub grids: &'a [u16],
}

/// Writes a `.hitmap` file. Names are cut to 24 bytes.
///
/// # Panics
/// When the counts do not fit together, or the file.
pub fn encode(contents: &Contents) -> Vec<u8> {
    let Contents { cell, least, size, parts, states, bricks, grids } = contents;
    let cells: usize = bricks.iter().map(|brick| brick.parts.len()).sum();
    let names = (parts.len() + states.len()) * NAME_BYTES;
    let length = HEADER_BYTES + names + bricks.len() * 12 + grids.len() * 2 + cells;
    let mut bytes = Vec::with_capacity(length);
    let count = |of: usize| u8::try_from(of).expect("at most 255 parts and states");

    assert_eq!(grids.len(), states.len() * size.iter().product::<usize>(), "grids");
    assert!(bricks.iter().all(|brick| brick.bits.count_ones() as usize == brick.parts.len()), "cells");
    bytes.extend(MAGIC);
    bytes.extend(VERSION.to_le_bytes());
    bytes.extend((length as u32).to_le_bytes());
    bytes.extend(cell.to_le_bytes());
    bytes.extend(least.iter().flat_map(|at| at.to_le_bytes()));
    for along in size {
        bytes.extend(u16::try_from(*along).expect("at most 65535 bricks along an axis").to_le_bytes());
    }
    bytes.extend([count(parts.len()), count(states.len())]);
    bytes.extend((bricks.len() as u32).to_le_bytes());
    bytes.extend((cells as u32).to_le_bytes());
    for name in parts.iter().chain(*states) {
        push_name(&mut bytes, name);
    }
    let mut first = 0u32;

    for brick in *bricks {
        bytes.extend(brick.bits.to_le_bytes());
        bytes.extend(first.to_le_bytes());
        first += brick.parts.len() as u32;
    }
    bytes.extend(grids.iter().flat_map(|at| at.to_le_bytes()));
    bytes.extend(bricks.iter().flat_map(|brick| &brick.parts));

    bytes
}

fn push_name(bytes: &mut Vec<u8>, name: &str) {
    let mut padded = [0; NAME_BYTES];
    let end = name.floor_char_boundary(NAME_BYTES);

    padded[..end].copy_from_slice(&name.as_bytes()[..end]);
    bytes.extend(padded);
}
