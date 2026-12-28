//! The moving parts of a model, found as `findSurfaces` in `@aeronautic/controls` does:
//! first those that a rig names itself, then panels by their names.
use crate::additions::{Change, Piece};
use crate::controls::{Hand, Kind, MovingPart};
use crate::view::Triangle;
use aeronautic_airframe::{Mesh, Model};
use glam::{DVec3, Vec3};
use serde_json::Value;

/// What moves less than this has not moved.
const STILL_METERS: f64 = 1e-3;

/// Fixed structure that is named after what moves in it.
const FIXED: [&str; 16] = [
    "well", "bay", "recess", "cavity", "seal", "fairing", "housing", "track", "actuator", "mount", "hinge",
    "pod", "light", "antenna", "nozzle", "petal",
];

/// Names of a kind, and how far one turns that only its name tells of, degrees. The first
/// that fits wins, so what is told by more comes before what is told by less.
const KINDS: [(Kind, &[&str], f64); 13] = [
    (Kind::DragRudder, &["dragrudder", "splitrudder", "deceleron", "clamshell"], 50.0),
    (Kind::Elevon, &["elevon"], 30.0),
    (Kind::Stabilator, &["stabilator", "taileron", "allmoving"], 25.0),
    (Kind::Canard, &["canard", "foreplane"], 25.0),
    (Kind::Aileron, &["aileron", "flaperon"], 25.0),
    (Kind::Elevator, &["elevator"], 25.0),
    (Kind::Rudder, &["rudder"], 30.0),
    (Kind::LeadingEdge, &["leflap", "leadingedge", "slat", "lef_"], 25.0),
    (Kind::Flap, &["flap"], 40.0),
    (Kind::Airbrake, &["airbrake", "speedbrake"], 60.0),
    (Kind::Airbrake, &["spoiler"], 60.0),
    (Kind::Flap, &["gear", "wheel"], 0.0),
    (Kind::Flap, &["stick", "pedal"], 0.0),
];

fn kind_of(name: &str) -> Option<(Kind, f64)> {
    let plain = name.to_lowercase();
    let run_on: String = plain.chars().filter(|letter| !matches!(letter, ' ' | '-' | '.')).collect();
    let joined = run_on.replace('_', "");
    let fits = |word: &&str| run_on.contains(*word) || joined.contains(*word);

    KINDS
        .iter()
        .find(|(_, words, _)| words.iter().any(&fits))
        .filter(|(.., degrees)| *degrees > 0.0)
        .map(|(kind, _, degrees)| (*kind, *degrees))
}

/// How far a rig says that a node turns, radians, or `None` if it does not.
fn rigged_throw(extras: &Value) -> Option<f64> {
    if extras.get("ctrl_type")?.as_str()? != "rotation" {
        return None;
    }

    let limit = |name: &str| extras.get(name).and_then(Value::as_f64).unwrap_or(0.0).abs();
    let unit = extras.get("unit").and_then(Value::as_str).unwrap_or("deg");
    let radians = match unit {
        "rad" => 1.0,
        "normalized" => extras.get("deg_per_unit").and_then(Value::as_f64).unwrap_or(1.0).to_radians(),
        _ => 1_f64.to_radians(),
    };

    Some(limit("min").max(limit("max")) * radians)
}

fn hand_of(name: &str, triangles: &[Triangle]) -> Hand {
    let lower = name.to_lowercase();
    let mut words = lower.split(|letter: char| !letter.is_alphabetic());

    if let Some(hand) = words.find_map(|word| match word {
        "l" | "left" | "port" => Some(Hand::Left),
        "r" | "right" | "starboard" | "stbd" => Some(Hand::Right),
        "c" | "centre" | "center" => Some(Hand::Centre),
        _ => None,
    }) {
        return hand;
    }

    let points = (triangles.len() * 3).max(1) as f64;
    let middle = triangles.iter().flatten().map(|point| point.x).sum::<f64>() / points;

    match middle {
        middle if middle.abs() < 0.05 => Hand::Centre,
        middle if middle > 0.0 => Hand::Right,
        _ => Hand::Left,
    }
}

/// From the frame that the tools share, x aft and z along the left wing, to the aircraft's
/// own axes: x right, y up, z aft.
pub fn own_axes(mesh: &Mesh) -> Vec<Triangle> {
    let turn = |corner: Vec3| {
        let corner = corner.as_dvec3();

        DVec3::new(-corner.z, corner.y, corner.x)
    };

    mesh.triangles.iter().map(|triangle| triangle.corners.map(turn)).collect()
}

/// Finds the parts of a model that turn it, or brake it, among the triangles that `mesh`
/// has of it.
pub fn find(model: &Model, mesh: &Mesh) -> Vec<MovingPart> {
    let rigged = |node: usize| rigged_throw(&model.nodes[node].extras);
    let is_any_rigged = (0..model.nodes.len())
        .any(|node| rigged(node).is_some() && kind_of(&model.nodes[node].name).is_some());
    let part_of = |node: usize| {
        let name = &model.nodes[node].name;
        let lower = name.to_lowercase();
        let (kind, degrees) = kind_of(name)?;

        if is_any_rigged {
            return Some((kind, rigged(node)?));
        }

        (!FIXED.iter().any(|word| lower.contains(word))).then_some((kind, degrees.to_radians()))
    };
    // The outermost node of a name holds all of the part
    let mut parts: Vec<Option<usize>> = vec![None; model.nodes.len()];

    for node in 0..model.nodes.len() {
        let above = model.nodes[node].parent.and_then(|parent| parts[parent]);

        parts[node] = above.or_else(|| part_of(node).map(|_| node));
    }

    let triangles = own_axes(mesh);

    (0..model.nodes.len())
        .filter(|&node| parts[node] == Some(node))
        .filter_map(|node| {
            let (kind, throw_radians) = part_of(node)?;
            let triangles: Vec<Triangle> = mesh
                .triangles
                .iter()
                .zip(&triangles)
                .filter(|(triangle, _)| parts[triangle.node as usize] == Some(node))
                .map(|(_, corners)| *corners)
                .collect();
            let hand = hand_of(&model.nodes[node].name, &triangles);

            (!triangles.is_empty()).then_some(MovingPart { kind, hand, throw_radians, triangles })
        })
        .collect()
}

/// What is different in another state of the aircraft: `clean` and `other` are its meshes
/// in both, and `model` the one that `other` was made of.
///
/// # Errors
///
/// If the other state has less of the aircraft, which nothing added to it can say, or if
/// nothing is different.
pub fn change(name: &str, model: &Model, clean: &Mesh, other: &Mesh) -> Result<Change, String> {
    let by_node = |mesh: &Mesh| {
        let mut nodes = vec![Vec::new(); model.nodes.len()];

        for (triangle, corners) in mesh.triangles.iter().zip(own_axes(mesh)) {
            nodes[triangle.node as usize].push(corners);
        }

        nodes
    };
    let (before, after) = (by_node(clean), by_node(other));
    let is_still = |one: &[Triangle], two: &[Triangle]| {
        one.len() == two.len()
            && one
                .iter()
                .flatten()
                .zip(two.iter().flatten())
                .all(|(one, two)| one.distance(*two) < STILL_METERS)
    };
    let mut left = Vec::new();
    let mut has_moved = false;
    let mut change = Change { name: name.to_owned(), ..Change::default() };

    for (node, (before, after)) in before.into_iter().zip(after).enumerate() {
        let name = &model.nodes[node].name;

        if is_still(&before, &after) {
            left.extend(before);
        } else if after.is_empty() {
            return Err(format!("it leaves out {name}. Capture an aircraft without it as a file of its own"));
        } else {
            has_moved |= !before.is_empty();
            change.pieces.push(Piece { name: name.clone(), triangles: after });
        }
    }
    if change.pieces.is_empty() {
        return Err("nothing moves or is added in it".to_owned());
    }

    change.left = has_moved.then_some(left);

    Ok(change)
}
