//! A `.glb`'s two chunks, and careful reading of its JSON.
use crate::Error;
use serde_json::Value;

const MAGIC: &[u8] = b"glTF";
const JSON_CHUNK: &[u8] = b"JSON";
const BINARY_CHUNK: &[u8] = b"BIN\0";

/// A file's JSON, and the bytes its first buffer has.
pub struct Container<'a> {
    pub json: Value,
    pub binary: &'a [u8],
}

pub fn open(bytes: &[u8]) -> Result<Container<'_>, Error> {
    if bytes.get(..4) != Some(MAGIC) {
        return Err(Error::new("not a .glb. Export the model as binary glTF"));
    }

    let (mut json, mut binary) = (None, &[][..]);
    let mut rest = bytes.get(12..).unwrap_or_default();

    while let Some((head, tail)) = rest.split_at_checked(8) {
        let length = u32::from_le_bytes([head[0], head[1], head[2], head[3]]) as usize;
        let (chunk, after) =
            tail.split_at_checked(length).ok_or_else(|| Error::new("the file is cut short"))?;

        match &head[4..] {
            JSON_CHUNK => json = Some(chunk),
            BINARY_CHUNK => binary = chunk,
            _ => {}
        }
        rest = after;
    }

    let json = json.ok_or_else(|| Error::new("the file has no JSON chunk"))?;
    let json =
        serde_json::from_slice(json).map_err(|error| Error::new(format!("its JSON is broken: {error}")))?;

    Ok(Container { json, binary })
}

/// The things of one kind that a file lists, none when it has none.
pub fn list<'a>(json: &'a Value, key: &str) -> &'a [Value] {
    json[key].as_array().map_or(&[], Vec::as_slice)
}

pub fn whole(json: &Value, key: &str) -> Option<usize> {
    json[key].as_u64().map(|number| number as usize)
}

pub fn need(json: &Value, key: &str) -> Result<usize, Error> {
    whole(json, key).ok_or_else(|| Error::new(format!("a {key:?} is missing or no whole number")))
}

pub fn numbers<const N: usize>(json: &Value, key: &str) -> Option<[f32; N]> {
    let list = json[key].as_array()?;

    (list.len() == N).then(|| std::array::from_fn(|at| list[at].as_f64().unwrap_or(0.0) as f32))
}

pub fn text(json: &Value, key: &str) -> String {
    json[key].as_str().unwrap_or_default().to_owned()
}
