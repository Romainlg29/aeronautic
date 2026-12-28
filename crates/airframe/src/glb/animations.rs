//! A file's clips.
use super::accessors::Accessors;
use super::container::{list, need, text};
use crate::Error;
use glam::{Quat, Vec3};
use serde_json::Value;

#[derive(Clone, Debug)]
pub struct Clip {
    pub name: String,
    /// The seconds of its first and last key
    pub start: f32,
    pub end: f32,
    pub channels: Vec<Channel>,
}

/// What moves one node.
#[derive(Clone, Debug)]
pub struct Channel {
    pub node: usize,
    pub track: Track,
}

#[derive(Clone, Debug)]
pub enum Track {
    Translation(Keys<Vec3>),
    Rotation(Keys<Quat>),
    Scale(Keys<Vec3>),
}

#[derive(Clone, Debug)]
pub struct Keys<T> {
    seconds: Vec<f32>,
    values: Vec<T>,
    is_stepped: bool,
}

impl<T: Copy> Keys<T> {
    pub fn at(&self, seconds: f32, blend: impl Fn(T, T, f32) -> T) -> T {
        let after = self.seconds.partition_point(|key| *key <= seconds);

        if after == 0 {
            return self.values[0];
        }
        if after == self.seconds.len() || self.is_stepped {
            return self.values[after - 1];
        }
        let (from, to) = (self.seconds[after - 1], self.seconds[after]);

        blend(self.values[after - 1], self.values[after], (seconds - from) / (to - from))
    }
}

/// `places` is where each of the file's nodes went in the model, if anywhere.
pub fn read(accessors: &Accessors, places: &[Option<usize>]) -> Result<Vec<Clip>, Error> {
    list(&accessors.file.json, "animations").iter().map(|clip| read_clip(accessors, clip, places)).collect()
}

fn read_clip(accessors: &Accessors, clip: &Value, places: &[Option<usize>]) -> Result<Clip, Error> {
    let (mut start, mut end) = (f32::INFINITY, f32::NEG_INFINITY);
    let mut channels = Vec::new();

    for channel in list(clip, "channels") {
        let target = &channel["target"];
        let Some(node) = need(target, "node").ok().and_then(|node| places.get(node).copied().flatten())
        else {
            continue;
        };
        let sampler = &list(clip, "samplers")
            .get(need(channel, "sampler")?)
            .ok_or_else(|| Error::new("a clip lacks one of its samplers"))?;
        let seconds: Vec<f32> =
            accessors.read::<1>(need(sampler, "input")?)?.iter().map(|key| key[0] as f32).collect();
        let (Some(first), Some(last)) = (seconds.first(), seconds.last()) else { continue };

        (start, end) = (start.min(*first), end.max(*last));
        let output = need(sampler, "output")?;
        let points =
            |values: Vec<[f64; 3]>| values.into_iter().map(|value| Vec3::from(value.map(|v| v as f32)));
        let turns = |values: Vec<[f64; 4]>| {
            values.into_iter().map(|value| Quat::from_array(value.map(|v| v as f32)).normalize())
        };
        let track = match target["path"].as_str() {
            Some("translation") => {
                Track::Translation(keys(sampler, seconds, points(accessors.read(output)?))?)
            }
            Some("scale") => Track::Scale(keys(sampler, seconds, points(accessors.read(output)?))?),
            Some("rotation") => Track::Rotation(keys(sampler, seconds, turns(accessors.read(output)?))?),
            _ => continue,
        };

        channels.push(Channel { node, track });
    }

    Ok(Clip { name: text(clip, "name"), start, end, channels })
}

fn keys<T>(sampler: &Value, seconds: Vec<f32>, values: impl Iterator<Item = T>) -> Result<Keys<T>, Error> {
    let interpolation = sampler["interpolation"].as_str().unwrap_or("LINEAR");
    // A cubic key is its tangent, its value and its other tangent. Between keys it is
    // drawn straight here
    let values: Vec<T> =
        if interpolation == "CUBICSPLINE" { values.skip(1).step_by(3).collect() } else { values.collect() };

    if values.len() != seconds.len() {
        return Err(Error::new("a clip has not as many values as keys"));
    }

    Ok(Keys { seconds, values, is_stepped: interpolation == "STEP" })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blends_between_keys_and_holds_beyond_them() {
        let keys = Keys { seconds: vec![1.0, 2.0], values: vec![0.0f32, 10.0], is_stepped: false };
        let blend = |from: f32, to: f32, part: f32| from + (to - from) * part;

        assert_eq!(keys.at(0.0, blend), 0.0);
        assert_eq!(keys.at(1.5, blend), 5.0);
        assert_eq!(keys.at(3.0, blend), 10.0);
    }
}
