use crate::levels::{encode_fluctuation, encode_square_meters};
use crate::parse::{BAND_NAME_BYTES, HEADER_BYTES, MAGIC, STATE_BYTES, VERSION};
use crate::{Band, Look};

/// What a `.rcs` file is made of.
pub struct Contents<'a> {
    /// Entries along a square's side
    pub side: usize,
    pub is_symmetric: bool,
    pub bands: &'a [Band<'a>],
    pub states: &'a [&'a str],
    /// By state, band, square, row and column
    pub looks: &'a [Look],
}

/// Writes a `.rcs` file. Names are cut to 8 bytes for a band and 24 for a state.
///
/// # Panics
/// When there are not as many looks as the rest calls for.
pub fn encode(contents: &Contents) -> Vec<u8> {
    let Contents { side, is_symmetric, bands, states, looks } = contents;
    let squares = if *is_symmetric { 1 } else { 2 };

    assert_eq!(looks.len(), side * side * squares * bands.len() * states.len(), "looks");
    assert!(*side >= 2 && *side <= usize::from(u16::MAX), "a square of {side}");
    let mut bytes = Vec::with_capacity(HEADER_BYTES + looks.len() * 2);

    bytes.extend_from_slice(&MAGIC);
    bytes.extend_from_slice(&VERSION.to_le_bytes());
    bytes.extend_from_slice(&(*side as u16).to_le_bytes());
    bytes.extend_from_slice(&[squares as u8, bands.len() as u8, states.len() as u8, 0, 0, 0]);
    for band in *bands {
        push_name::<BAND_NAME_BYTES>(&mut bytes, band.name);
        bytes.extend_from_slice(&band.least_gigahertz.to_le_bytes());
        bytes.extend_from_slice(&band.greatest_gigahertz.to_le_bytes());
    }
    for state in *states {
        push_name::<STATE_BYTES>(&mut bytes, state);
    }
    for look in *looks {
        bytes.push(encode_square_meters(look.square_meters));
        bytes.push(encode_fluctuation(look.fluctuation));
    }

    bytes
}

fn push_name<const LENGTH: usize>(bytes: &mut Vec<u8>, name: &str) {
    let mut padded = [0; LENGTH];
    let end = name.floor_char_boundary(LENGTH);

    padded[..end].copy_from_slice(&name.as_bytes()[..end]);
    bytes.extend_from_slice(&padded);
}
