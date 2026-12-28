//! A file's buffer views, unpacked.
use super::container::{Container, list, need, whole};
use super::planes;
use crate::Error;
use serde_json::Value;
use std::borrow::Cow;

const MESHOPT_NAMES: [&str; 2] = ["EXT_meshopt_compression", "KHR_meshopt_compression"];
const PLANES_NAME: &str = "PORTFOLIO_planes";

/// The bytes of one buffer view, and how far apart its things are when it says so.
pub struct View<'a> {
    pub bytes: Cow<'a, [u8]>,
    pub stride: Option<usize>,
}

/// Unpacks one view. Only what is read is unpacked: a view of a texture never is.
pub fn unpack<'a>(file: &Container<'a>, index: usize) -> Result<View<'a>, Error> {
    let view = list(&file.json, "bufferViews")
        .get(index)
        .ok_or_else(|| Error::new(format!("there is no buffer view {index}")))?;
    let extensions = &view["extensions"];
    let bytes = if let Some(packed) = MESHOPT_NAMES.iter().find_map(|name| extensions.get(name)) {
        Cow::Owned(unpack_meshopt(packed, slice(file, packed)?)?)
    } else if let Some(packed) = extensions.get(PLANES_NAME) {
        Cow::Owned(planes::unpack(packed, slice(file, packed)?)?)
    } else {
        Cow::Borrowed(slice(file, view)?)
    };

    Ok(View { bytes, stride: whole(view, "byteStride") })
}

fn slice<'a>(file: &Container<'a>, view: &Value) -> Result<&'a [u8], Error> {
    if need(view, "buffer")? != 0 {
        return Err(Error::new("its geometry is in another file. Export the model as one .glb"));
    }
    let start = whole(view, "byteOffset").unwrap_or(0);
    let end = start.saturating_add(need(view, "byteLength")?);

    file.binary.get(start..end).ok_or_else(|| Error::new("a buffer view ends past the file"))
}

fn unpack_meshopt(packed: &Value, bytes: &[u8]) -> Result<Vec<u8>, Error> {
    let (stride, count) = (need(packed, "byteStride")?, need(packed, "count")?);
    let failed = |error: meshopt::Error| Error::new(format!("meshopt cannot unpack a buffer: {error}"));

    match (packed["mode"].as_str(), stride) {
        (Some("ATTRIBUTES"), 4) => attributes::<4>(packed, bytes, count),
        (Some("ATTRIBUTES"), 8) => attributes::<8>(packed, bytes, count),
        (Some("ATTRIBUTES"), 12) => attributes::<12>(packed, bytes, count),
        (Some("ATTRIBUTES"), 16) => attributes::<16>(packed, bytes, count),
        (Some("TRIANGLES"), 2) => Ok(shorts(&meshopt::decode_index_buffer(bytes, count).map_err(failed)?)),
        (Some("TRIANGLES"), 4) => Ok(words(&meshopt::decode_index_buffer(bytes, count).map_err(failed)?)),
        (Some("INDICES"), 2) => Ok(shorts(&meshopt::decode_index_sequence(bytes, count).map_err(failed)?)),
        (Some("INDICES"), 4) => Ok(words(&meshopt::decode_index_sequence(bytes, count).map_err(failed)?)),
        (mode, stride) => Err(Error::new(format!("cannot unpack meshopt's {mode:?} of {stride} bytes"))),
    }
}

fn attributes<const STRIDE: usize>(packed: &Value, bytes: &[u8], count: usize) -> Result<Vec<u8>, Error> {
    let points: Vec<Point<STRIDE>> = meshopt::decode_vertex_buffer(bytes, count)
        .map_err(|error| Error::new(format!("meshopt cannot unpack a buffer: {error}")))?;
    let mut plain: Vec<u8> = points.iter().flat_map(|point| point.0).collect();

    match packed["filter"].as_str().unwrap_or("NONE") {
        // Only normals and colours are told so, and neither is read
        "NONE" | "OCTAHEDRAL" | "COLOR" => {}
        "EXPONENTIAL" => unfilter_exponents(&mut plain),
        "QUATERNION" => unfilter_quaternions(&mut plain),
        other => return Err(Error::new(format!("does not know meshopt's filter {other:?}"))),
    }

    Ok(plain)
}

#[derive(Clone, Copy)]
#[repr(transparent)]
struct Point<const STRIDE: usize>([u8; STRIDE]);

impl<const STRIDE: usize> Default for Point<STRIDE> {
    fn default() -> Self {
        Self([0; STRIDE])
    }
}

/// Each number is its exponent in the high byte and its digits in the other three.
fn unfilter_exponents(bytes: &mut [u8]) {
    for word in bytes.as_chunks_mut::<4>().0 {
        let packed = i32::from_le_bytes([word[0], word[1], word[2], word[3]]);
        let number = ((packed << 8) >> 8) as f32 * 2f32.powi(packed >> 24);

        word.copy_from_slice(&number.to_le_bytes());
    }
}

fn unfilter_quaternions(bytes: &mut [u8]) {
    let mut turns: Vec<[i16; 4]> = bytes
        .as_chunks::<8>()
        .0
        .iter()
        .map(|turn| std::array::from_fn(|at| i16::from_le_bytes([turn[at * 2], turn[at * 2 + 1]])))
        .collect();

    meshopt::decode_filter_quat(&mut turns);
    for (place, number) in bytes.as_chunks_mut::<2>().0.iter_mut().zip(turns.iter().flatten()) {
        place.copy_from_slice(&number.to_le_bytes());
    }
}

fn shorts(numbers: &[u16]) -> Vec<u8> {
    numbers.iter().flat_map(|number| number.to_le_bytes()).collect()
}

fn words(numbers: &[u32]) -> Vec<u8> {
    numbers.iter().flat_map(|number| number.to_le_bytes()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unfilters_an_exponent() {
        // 3 × 2⁻¹
        let mut bytes = ((-1i32 << 24) | 3).to_le_bytes();

        unfilter_exponents(&mut bytes);

        assert_eq!(f32::from_le_bytes(bytes), 1.5);
    }
}
