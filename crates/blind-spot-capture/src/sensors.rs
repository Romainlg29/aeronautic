//! Who looks, and from where: from a file, or from what the model's rig says.
use aeronautic_airframe::{Error, Model, Node};
use glam::Vec3;
use serde::Deserialize;
use std::collections::BTreeMap;
use std::path::Path;

/// Between the eyes, where the rig does not say.
const EYES_APART_METERS: f32 = 0.063;

/// The pilot, or a sensor. With several apertures it sees what any of them does.
#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Sensor {
    pub name: String,
    pub from: Vec<Aperture>,
    /// Nodes and materials it sees through, in which `*` stands for anything
    #[serde(default)]
    pub through: Vec<String>,
}

/// One place to look from. Directions and offsets are the aircraft's own, whichever way
/// the model faces: x right, y up, and the nose to -z.
#[derive(Clone, Debug, Default, Deserialize, PartialEq)]
#[serde(deny_unknown_fields, default, rename_all = "camelCase")]
pub struct Aperture {
    /// Where it is, or nothing for the model's origin
    pub node: Option<String>,
    pub offset_meters: [f32; 3],
    /// The middle of its field of view, or nothing for the node's own -z
    pub toward: Option<[f32; 3]>,
    /// From edge to edge, or nothing for all round
    pub field_of_view_degrees: Option<f32>,
}

/// Reads a file of sensors: a JSON list.
pub fn read_sensors(path: &Path) -> Result<Vec<Sensor>, Error> {
    let wrong = |error: &dyn std::fmt::Display| Error::new(format!("{}: {error}", path.display()));
    let text = std::fs::read_to_string(path).map_err(|error| wrong(&error))?;
    let sensors: Vec<Sensor> = serde_json::from_str(&text).map_err(|error| wrong(&error))?;

    check(&sensors).map_err(|error| wrong(&error))?;

    Ok(sensors)
}

fn check(sensors: &[Sensor]) -> Result<(), Error> {
    if sensors.is_empty() || sensors.len() > usize::from(u8::MAX) {
        return Err(Error::new("lists no sensor, or more than 255"));
    }
    for (at, sensor) in sensors.iter().enumerate() {
        let wrong = |what: &str| Err(Error::new(format!("sensor {:?} {what}", sensor.name)));

        // A longer name would be cut in the file, and not be found by the app
        if sensor.name.is_empty() || sensor.name.len() > 16 {
            return wrong("needs a name of 1 to 16 bytes");
        }
        if sensors[..at].iter().any(|other| other.name == sensor.name) {
            return wrong("is listed twice");
        }
        if sensor.from.is_empty() {
            return wrong("looks from nowhere: name a node in its \"from\"");
        }
        for aperture in &sensor.from {
            if aperture.toward.is_some_and(|toward| Vec3::from(toward).try_normalize().is_none()) {
                return wrong("looks toward nothing: give \"toward\" a length");
            }
            if aperture.field_of_view_degrees.is_some_and(|degrees| !(degrees > 0.0 && degrees <= 360.0)) {
                return wrong("needs a fieldOfViewDegrees above 0, and 360 at most");
            }
        }
    }

    Ok(())
}

/// The sensors that a model's rig has: the pilot at `vr_anchor: seated_eye`, and one for
/// each `sensor_type` that has a `fov_deg_hint`, with all of its apertures.
pub fn sensors_of(model: &Model) -> Vec<Sensor> {
    let mut by_type: BTreeMap<&str, Vec<Aperture>> = BTreeMap::new();

    for node in &model.nodes {
        let kind = node.extras["sensor_type"].as_str();
        let degrees = node.extras["fov_deg_hint"].as_f64();
        // What has an anchor is only the part it is on
        let (Some(kind), Some(degrees), true) = (kind, degrees, node.extras["anchor"].is_null()) else {
            continue;
        };

        by_type.entry(kind).or_default().push(Aperture {
            node: Some(node.name.clone()),
            field_of_view_degrees: Some(degrees as f32),
            ..Aperture::default()
        });
    }
    let others = by_type.into_iter().map(|(kind, from)| Sensor {
        name: kind.into(),
        from,
        through: covers_of(model, kind),
    });

    pilot_of(model).into_iter().chain(others).collect()
}

/// Both eyes, behind whatever glass the model has.
fn pilot_of(model: &Model) -> Option<Sensor> {
    let node = model.nodes.iter().find(|node| node.extras["vr_anchor"] == "seated_eye")?;
    let apart = node.extras["ipd_default_m"].as_f64().map_or(EYES_APART_METERS, |meters| meters as f32);
    let eye = |right: f32| Aperture {
        node: Some(node.name.clone()),
        offset_meters: [right, 0.0, 0.0],
        ..Aperture::default()
    };
    let glass = model.materials.iter().filter(|material| material.is_see_through);

    Some(Sensor {
        name: "pilot".into(),
        from: vec![eye(-0.5 * apart), eye(0.5 * apart)],
        through: glass.map(|material| material.name.clone()).collect(),
    })
}

/// What a sensor of this kind looks out of: the windows that its apertures are the `anchor`
/// of, and a radome whose `hide_to_reveal` names one.
fn covers_of(model: &Model, kind: &str) -> Vec<String> {
    let houses = |node: &Node| node.extras["sensor_type"] == kind && !node.extras["anchor"].is_null();
    let covers = |node: &Node| {
        let revealed = node.extras["hide_to_reveal"].as_str().and_then(|name| model.find_node(name));

        houses(node) || revealed.is_some_and(|at| houses(&model.nodes[at]))
    };

    model.nodes.iter().filter(|node| covers(node)).map(|node| node.name.clone()).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(text: &str) -> Result<Vec<Sensor>, Error> {
        let sensors: Vec<Sensor> =
            serde_json::from_str(text).map_err(|error| Error::new(error.to_string()))?;

        check(&sensors).map(|()| sensors)
    }

    #[test]
    fn reads_a_list_of_sensors() {
        let sensors = read(
            r#"[{ "name": "radar", "through": ["Radome*"],
                  "from": [{ "node": "ARRAY", "toward": [0, 0, -1], "fieldOfViewDegrees": 120 }] }]"#,
        )
        .unwrap();

        assert_eq!(sensors[0].from[0].field_of_view_degrees, Some(120.0));
        assert_eq!(sensors[0].from[0].toward, Some([0.0, 0.0, -1.0]));
        assert_eq!(sensors[0].through, ["Radome*"]);
    }

    #[test]
    fn says_what_is_wrong_with_a_sensor() {
        let error = |text| read(text).unwrap_err().to_string();

        assert!(error("[]").contains("no sensor"));
        assert!(error(r#"[{ "name": "a", "from": [] }]"#).contains("from nowhere"));
        assert!(error(r#"[{ "name": "a name that is too long", "from": [{}] }]"#).contains("16 bytes"));
        assert!(error(r#"[{ "name": "a", "from": [{}] }, { "name": "a", "from": [{}] }]"#).contains("twice"));
        assert!(error(r#"[{ "name": "a", "from": [{ "toward": [0, 0, 0] }] }]"#).contains("toward"));
        assert!(error(r#"[{ "name": "a", "from": [{ "fieldOfViewDegrees": 0 }] }]"#).contains("above 0"));
        assert!(error(r#"[{ "name": "a", "form": [{}] }]"#).contains("form"));
    }
}
