//! From a file's scene to a `Model`.
use super::accessors::Accessors;
use super::animations;
use super::container::{self, list, need, numbers, text, whole};
use crate::pose::Place;
use crate::{Error, Material, Model, Node};
use glam::{Mat4, Quat, Vec3};
use serde_json::Value;
use std::rc::Rc;
use std::sync::Arc;

const TRIANGLES: usize = 4;

/// What one material covers of a part. Shared by the parts that are copies of one.
#[derive(Clone, Debug)]
pub struct Primitive {
    pub material: usize,
    points: Arc<[Vec3]>,
    corners: Arc<[u32]>,
}

impl Primitive {
    pub fn triangles(&self) -> impl Iterator<Item = [Vec3; 3]> {
        self.corners
            .as_chunks::<3>()
            .0
            .iter()
            .map(|corners| std::array::from_fn(|corner| self.points[corners[corner] as usize]))
    }
}

pub fn read(bytes: &[u8]) -> Result<Model, Error> {
    let accessors = Accessors::new(container::open(bytes)?);
    let json = &accessors.file.json;
    let mut materials: Vec<Material> = list(json, "materials").iter().map(read_material).collect();

    // For what has no material
    materials.push(Material {
        name: String::new(),
        reflectance: None,
        is_invisible: false,
        is_see_through: false,
    });
    let meshes = list(json, "meshes")
        .iter()
        .map(|mesh| read_mesh(&accessors, mesh, materials.len() - 1).map(Rc::new))
        .collect::<Result<Vec<_>, _>>()?;
    let (nodes, places) = read_nodes(json, &meshes)?;
    let clips = animations::read(&accessors, &places)?;
    let outside = list(json, "nodes")
        .iter()
        .zip(&places)
        .filter(|(_, place)| place.is_none())
        .map(|(node, _)| text(node, "name"))
        .collect();

    Ok(Model { nodes, materials, outside, clips })
}

fn read_material(material: &Value) -> Material {
    let surface = &material["pbrMetallicRoughness"];
    let [red, green, blue, alpha] = numbers::<4>(surface, "baseColorFactor").unwrap_or([1.0; 4]);
    let luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    let mode = material["alphaMode"].as_str().unwrap_or("OPAQUE");
    let transmission = &material["extensions"]["KHR_materials_transmission"]["transmissionFactor"];

    Material {
        name: text(material, "name"),
        reflectance: surface["baseColorTexture"].is_null().then_some(luminance),
        is_invisible: mode != "OPAQUE" && alpha == 0.0,
        is_see_through: mode == "BLEND" || transmission.as_f64().is_some_and(|part| part > 0.0),
    }
}

fn read_mesh(accessors: &Accessors, mesh: &Value, no_material: usize) -> Result<Vec<Primitive>, Error> {
    let mut primitives = Vec::new();

    for primitive in list(mesh, "primitives") {
        match whole(primitive, "mode").unwrap_or(TRIANGLES) {
            TRIANGLES => {}
            // Points and lines have no surface
            0..=3 => continue,
            _ => return Err(Error::new("does not read triangle strips or fans. Export plain triangles")),
        }
        let points: Arc<[Vec3]> = accessors
            .read::<3>(need(&primitive["attributes"], "POSITION")?)?
            .iter()
            .map(|point| Vec3::from(point.map(|number| number as f32)))
            .collect();
        let corners: Arc<[u32]> = match whole(primitive, "indices") {
            Some(index) => accessors.read::<1>(index)?.iter().map(|corner| corner[0] as u32).collect(),
            None => (0..points.len() as u32).collect(),
        };

        if corners.iter().any(|corner| *corner as usize >= points.len()) {
            return Err(Error::new(format!("mesh {:?} has a corner without a point", text(mesh, "name"))));
        }
        primitives.push(Primitive {
            material: whole(primitive, "material").unwrap_or(no_material),
            points,
            corners,
        });
    }

    Ok(primitives)
}

/// The scene's nodes, parents first, and where each of the file's went.
fn read_nodes(json: &Value, meshes: &[Rc<Vec<Primitive>>]) -> Result<(Vec<Node>, Vec<Option<usize>>), Error> {
    let listed = list(json, "nodes");
    let scene = &list(json, "scenes").get(whole(json, "scene").unwrap_or(0));
    let roots = scene.map_or(&[][..], |scene| list(scene, "nodes"));
    let mut places = vec![None; listed.len()];
    let mut nodes = Vec::with_capacity(listed.len());
    let mut ahead: Vec<(usize, Option<usize>)> = below(roots, None);

    while let Some((index, parent)) = ahead.pop() {
        let node = listed.get(index).ok_or_else(|| Error::new(format!("there is no node {index}")))?;

        if places[index].replace(nodes.len()).is_some() {
            return Err(Error::new(format!("node {index} has two parents")));
        }
        ahead.extend(below(list(node, "children"), Some(nodes.len())));

        let place = read_place(node);
        let mesh = whole(node, "mesh").and_then(|mesh| meshes.get(mesh));

        nodes.push(Node {
            name: text(node, "name"),
            parent,
            rest: place.matrix(),
            extras: node["extras"].clone(),
            place,
            primitives: mesh.map_or_else(Vec::new, |mesh| mesh.to_vec()),
        });
    }

    Ok((nodes, places))
}

/// In reverse, as the last is taken first.
fn below(children: &[Value], parent: Option<usize>) -> Vec<(usize, Option<usize>)> {
    children.iter().rev().filter_map(|child| Some((child.as_u64()? as usize, parent))).collect()
}

fn read_place(node: &Value) -> Place {
    if let Some(matrix) = numbers::<16>(node, "matrix") {
        let (scale, rotation, translation) = Mat4::from_cols_array(&matrix).to_scale_rotation_translation();

        return Place { translation, rotation, scale };
    }

    Place {
        translation: numbers(node, "translation").map_or(Vec3::ZERO, Vec3::from_array),
        rotation: numbers(node, "rotation").map_or(Quat::IDENTITY, |turn| Quat::from_array(turn).normalize()),
        scale: numbers(node, "scale").map_or(Vec3::ONE, Vec3::from_array),
    }
}
