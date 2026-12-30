use crate::parse::{HEADER_BYTES, MAGIC, SENSOR_BYTES, SQUARES, STATE_BYTES, VERSION};
use crate::{CLEAR, Sensor};

/// What a `.blind` file is made of.
pub struct Contents<'a> {
    /// Entries along a square's side
    pub side: usize,
    pub sensors: &'a [Sensor<'a>],
    pub states: &'a [&'a str],
    /// How much of each entry is clear, from 0 to `CLEAR`, by state, sensor, square, row
    /// and column
    pub levels: &'a [u8],
}

/// Writes a `.blind` file. Names are cut to 16 bytes for a sensor and 24 for a state.
///
/// # Panics
/// When there are not as many levels as the rest calls for, or one is above `CLEAR`.
pub fn encode(contents: &Contents) -> Vec<u8> {
    let Contents { side, sensors, states, levels } = contents;

    assert_eq!(levels.len(), side * side * SQUARES * sensors.len() * states.len(), "levels");
    assert!(*side >= 2 && *side <= usize::from(u16::MAX), "a square of {side}");
    assert!(levels.iter().all(|level| *level <= CLEAR), "a level above {CLEAR}");
    let mut bytes = Vec::with_capacity(HEADER_BYTES + levels.len() / 2);

    bytes.extend_from_slice(&MAGIC);
    bytes.extend_from_slice(&VERSION.to_le_bytes());
    bytes.extend_from_slice(&(*side as u16).to_le_bytes());
    bytes.extend_from_slice(&[SQUARES as u8, sensors.len() as u8, states.len() as u8, 0, 0, 0]);
    for sensor in *sensors {
        push_name::<SENSOR_BYTES>(&mut bytes, sensor.name);
    }
    for state in *states {
        push_name::<STATE_BYTES>(&mut bytes, state);
    }
    for meters in sensors.iter().flat_map(|sensor| sensor.place_meters) {
        bytes.extend_from_slice(&meters.to_le_bytes());
    }
    bytes.extend(levels.chunks(2).map(|pair| pair[0] | pair[1] << 4));

    bytes
}

fn push_name<const LENGTH: usize>(bytes: &mut Vec<u8>, name: &str) {
    let mut padded = [0; LENGTH];
    let end = name.floor_char_boundary(LENGTH);

    padded[..end].copy_from_slice(&name.as_bytes()[..end]);
    bytes.extend_from_slice(&padded);
}
