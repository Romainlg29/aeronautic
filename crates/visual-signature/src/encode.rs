use crate::parse::{BAND, BAND_NAME_BYTES, HEADER_BYTES, MAGIC, STATE_BYTES, VERSION};
use crate::{COEFFICIENTS, Shown};
use aeronautic_signature::encode_square_meters;

/// What a `.visual` file is made of.
pub struct Contents<'a> {
    /// Entries along a square's side
    pub side: usize,
    pub is_symmetric: bool,
    pub states: &'a [&'a str],
    /// By state, square, row and column
    pub shown: &'a [Shown],
}

/// Writes a `.visual` file. Names of states are cut to 24 bytes.
///
/// # Panics
/// When there are not as many entries as the rest calls for.
pub fn encode(contents: &Contents) -> Vec<u8> {
    let Contents { side, is_symmetric, states, shown } = contents;
    let squares = if *is_symmetric { 1 } else { 2 };

    assert_eq!(shown.len(), side * side * squares * states.len(), "entries");
    assert!(*side >= 2 && *side <= usize::from(u16::MAX), "a square of {side}");
    let mut bytes = Vec::with_capacity(HEADER_BYTES + shown.len() * (COEFFICIENTS + 1));

    bytes.extend_from_slice(&MAGIC);
    bytes.extend_from_slice(&VERSION.to_le_bytes());
    bytes.extend_from_slice(&(*side as u16).to_le_bytes());
    bytes.extend_from_slice(&[squares as u8, 1, states.len() as u8, 0, 0, 0]);
    push_name::<BAND_NAME_BYTES>(&mut bytes, BAND.0);
    bytes.extend_from_slice(&BAND.1.to_le_bytes());
    bytes.extend_from_slice(&BAND.2.to_le_bytes());
    for state in *states {
        push_name::<STATE_BYTES>(&mut bytes, state);
    }
    for Shown { square_meters, returned } in *shown {
        let [all, shapes @ ..] = *returned;

        bytes.extend_from_slice(&[*square_meters, all].map(encode_square_meters));
        bytes.extend(shapes.map(|shape| encode_share(shape, all)));
    }

    bytes
}

/// A share from -1 to 1, as a signed byte.
fn encode_share(shape: f32, all: f32) -> u8 {
    let share = if all > 0.0 { shape / all } else { 0.0 };

    (share * 127.0).round().clamp(-127.0, 127.0) as i8 as u8
}

fn push_name<const LENGTH: usize>(bytes: &mut Vec<u8>, name: &str) {
    let mut padded = [0; LENGTH];
    let end = name.floor_char_boundary(LENGTH);

    padded[..end].copy_from_slice(&name.as_bytes()[..end]);
    bytes.extend_from_slice(&padded);
}
