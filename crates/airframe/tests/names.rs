//! Which node a name stands for, in a model of a wing with two pylons.
use aeronautic_airframe::Model;
use serde_json::{Value, json};

fn model(nodes: Value) -> Model {
    let mut text =
        json!({ "asset": { "version": "2.0" }, "scenes": [{ "nodes": [0] }], "nodes": nodes }).to_string();

    text.extend(std::iter::repeat_n(' ', text.len().next_multiple_of(4) - text.len()));
    let length = text.len() as u32;
    let numbers = [0x4654_6c67, 2, length + 20, length, 0x4e4f_534a];

    Model::parse(&[numbers.map(u32::to_le_bytes).concat(), text.into_bytes()].concat()).unwrap()
}

fn stores() -> Model {
    model(json!([
        { "name": "STORES", "children": [1, 3] },
        { "name": "PYLON", "children": [2] },
        { "name": "HOOK" },
        { "name": "MISSILE" },
        { "name": "SPARE" },
    ]))
}

/// With a pylon on each hardpoint, so with two hooks of one name.
fn wing() -> Model {
    let mut wing = model(json!([
        { "name": "WING", "children": [1, 2] },
        { "name": "HP_L" },
        { "name": "HP_R" },
    ]));

    wing.attach("HP_L", &stores(), "PYLON").unwrap();
    wing.attach("HP_R", &stores(), "PYLON").unwrap();

    wing
}

#[test]
fn hangs_a_store_from_the_pylon_that_a_path_names() {
    for hardpoint in ["HP_L", "HP_R"] {
        let mut wing = wing();
        let missile = wing.nodes.len();

        wing.attach(&format!("{hardpoint}/HOOK"), &stores(), "MISSILE").unwrap();

        let lineage: Vec<_> = wing.lineage(missile).collect();
        assert_eq!(lineage, ["MISSILE", "HOOK", "PYLON", hardpoint, "WING"]);
    }
}

#[test]
fn does_not_choose_between_nodes_of_one_name() {
    let error = wing().attach("HOOK", &stores(), "MISSILE").unwrap_err().to_string();

    // PYLON/HOOK would be two nodes as well
    assert!(error.contains("2 nodes") && error.contains("\"HP_L/HOOK\""), "{error}");
    // Nor is a path right when its names are in another order
    assert!(wing().attach("PYLON/HP_L/HOOK", &stores(), "MISSILE").is_err());
}

#[test]
fn says_when_a_part_is_outside_the_scene() {
    let error = |part| wing().attach("HP_L", &stores(), part).unwrap_err().to_string();

    assert!(error("SPARE").contains("not in its scene"), "{}", error("SPARE"));
    assert!(error("SPAER").contains("no node is called"), "{}", error("SPAER"));
}
