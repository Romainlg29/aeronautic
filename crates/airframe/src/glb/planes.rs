//! `PORTFOLIO_planes`: how the jets of portfolio-26 pack their geometry. Numbers as
//! what changes from one to the next, all their lowest bytes first. The twin of its
//! `apps/portfolio/src/loading/planes.ts`.
use super::container::{list, need};
use crate::Error;
use serde_json::Value;

pub fn unpack(stream: &Value, bytes: &[u8]) -> Result<Vec<u8>, Error> {
    let (items, planes) = (need(stream, "items")?, need(stream, "planes")?);
    let counts: Vec<usize> =
        list(stream, "counts").iter().map(|count| count.as_u64().unwrap_or(0) as usize).collect();
    let count: usize = counts.iter().sum();

    if !(1..=4).contains(&planes) || bytes.len() < count * items * planes {
        return Err(Error::new("a PORTFOLIO_planes stream is cut short"));
    }
    let mut numbers = join(bytes, count * items, planes);

    match stream["kind"].as_str() {
        Some("triangles") => Ok(corners(&numbers, &counts, planes)),
        Some("floats") => {
            add_up(&mut numbers, count, planes);
            floats(&numbers, stream, &counts, items)
        }
        kind => Err(Error::new(format!("does not read PORTFOLIO_planes of kind {kind:?}"))),
    }
}

/// Puts the bytes of each number back together.
fn join(bytes: &[u8], count: usize, planes: usize) -> Vec<u32> {
    let mut joined = vec![0; count];

    for (plane, bytes) in bytes.chunks_exact(count.max(1)).take(planes).enumerate() {
        for (number, byte) in joined.iter_mut().zip(bytes) {
            *number |= u32::from(*byte) << (plane * 8);
        }
    }

    joined
}

/// Adds up the changes, which wrap round at the number of bytes they are told in.
fn add_up(changes: &mut [u32], count: usize, planes: usize) {
    let spare = 32 - planes * 8;

    for changes in changes.chunks_exact_mut(count.max(1)) {
        let mut value = 0u32;

        for change in changes {
            // The lowest bit is its sign
            value = value.wrapping_add((*change >> 1) ^ (*change & 1).wrapping_neg());
            value = (((value << spare) as i32) >> spare) as u32;
            *change = value;
        }
    }
}

fn floats(steps: &[u32], stream: &Value, counts: &[usize], items: usize) -> Result<Vec<u8>, Error> {
    let exponents = list(stream, "exponents");
    let count: usize = counts.iter().sum();
    let mut bytes = Vec::with_capacity(steps.len() * 4);
    let mut first = 0;

    if exponents.len() != counts.len() {
        return Err(Error::new("a PORTFOLIO_planes stream lacks its exponents"));
    }
    for (points, exponent) in counts.iter().zip(exponents) {
        let step = 2f32.powi(exponent.as_i64().unwrap_or(0) as i32);

        for point in first..first + points {
            for item in 0..items {
                let number = steps[item * count + point] as i32 as f32 * step;

                bytes.extend_from_slice(&number.to_le_bytes());
            }
        }
        first += points;
    }

    Ok(bytes)
}

/// A corner is told by how far it is before the next point not yet used.
fn corners(steps: &[u32], counts: &[usize], planes: usize) -> Vec<u8> {
    let mut bytes = Vec::with_capacity(steps.len() * 4);
    let mut steps = steps.iter();

    for count in counts {
        let mut next = 0u32;

        for step in steps.by_ref().take(*count) {
            let corner = next.wrapping_sub(*step);

            if planes == 2 {
                bytes.extend_from_slice(&(corner as u16).to_le_bytes());
            } else {
                bytes.extend_from_slice(&corner.to_le_bytes());
            }
            if corner == next {
                next += 1;
            }
        }
    }

    bytes
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn adds_up_the_steps_of_each_mesh() {
        // Steps of 1, 3 and -2, twice their size with the sign in the lowest bit
        let stream =
            json!({ "kind": "floats", "items": 1, "planes": 2, "counts": [2, 1], "exponents": [-1, 0] });
        let bytes = unpack(&stream, &[2, 4, 9, 0, 0, 0]).unwrap();
        let numbers: Vec<f32> = bytes
            .as_chunks::<4>()
            .0
            .iter()
            .map(|word| f32::from_le_bytes([word[0], word[1], word[2], word[3]]))
            .collect();

        assert_eq!(numbers, [0.5, 1.5, -2.0]);
    }

    #[test]
    fn counts_corners_from_the_next_new_point() {
        let stream = json!({ "kind": "triangles", "items": 1, "planes": 2, "counts": [6] });
        let bytes = unpack(&stream, &[0, 0, 0, 1, 2, 0, 0, 0, 0, 0, 0, 0]).unwrap();
        let corners: Vec<u16> =
            bytes.as_chunks::<2>().0.iter().map(|short| u16::from_le_bytes([short[0], short[1]])).collect();

        assert_eq!(corners, [0, 1, 2, 2, 1, 3]);
    }
}
