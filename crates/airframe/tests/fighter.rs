//! The docs' own fighter, which is packed with meshopt.
use aeronautic_airframe::{Frame, Model, Selection, is_even};

fn fighter() -> Model {
    Model::open(concat!(env!("CARGO_MANIFEST_DIR"), "/../../apps/docs/public/fighter.glb")).unwrap()
}

#[test]
fn is_as_large_as_a_fighter() {
    let model = fighter();
    let mesh = model.mesh(&model.rest_pose(), &Selection::everything(), &Frame::default());
    let (least, greatest) = mesh.bounds();
    let size = greatest - least;

    assert!((14.0..22.0).contains(&size.x), "long: {size}");
    assert!((3.0..6.0).contains(&size.y), "high: {size}");
    assert!((9.0..15.0).contains(&size.z), "wide: {size}");
    // As good as symmetric
    assert!((least.z + greatest.z).abs() < 0.05, "{least} {greatest}");
}

#[test]
fn lifts_its_wheels() {
    let model = fighter();
    let lowest = |fraction| {
        let mut pose = model.rest_pose();

        pose.play(&model, "ANIM_Gear_Retract", fraction).unwrap();
        model.mesh(&pose, &Selection::everything(), &Frame::default()).bounds().0.y
    };

    assert!(lowest(1.0) > lowest(0.0) + 0.5, "{} {}", lowest(0.0), lowest(1.0));
}

#[test]
fn names_the_clips_it_has_when_one_is_missing() {
    let model = fighter();
    let error = model.rest_pose().play(&model, "ANIM_Fly", 1.0).unwrap_err();

    assert!(error.to_string().contains("ANIM_Gear_Retract"), "{error}");
}

#[test]
fn hangs_a_part_of_another_model() {
    let mut model = fighter();
    let count = model.nodes.len();
    let other = fighter();
    let part = other.nodes.iter().find(|node| node.name.starts_with("GEAR_")).unwrap();

    model.attach("ROOT_Fighter", &other, &part.name).unwrap();

    assert!(model.nodes.len() > count);
    assert_eq!(model.nodes[count].name, part.name);
    model.mesh(&model.rest_pose(), &Selection::everything(), &Frame::default());
}

#[test]
fn is_even_until_a_bay_door_is_gone() {
    let model = fighter();
    let mut pose = model.rest_pose();

    pose.play(&model, "ANIM_Gear_Retract", 1.0).unwrap();
    pose.play(&model, "ANIM_Bay_Open", 1.0).unwrap();
    let looks_even = |without: &[&str]| {
        let selection = Selection::everything().without_hidden(&model).without_nodes(without.iter().copied());
        let mesh = model.mesh(&pose, &selection, &Frame::default());
        let triangles: Vec<_> = mesh.triangles.iter().map(|triangle| triangle.corners).collect();

        is_even(&triangles, &vec![1.0; triangles.len()])
    };

    assert!(looks_even(&[]));
    assert!(!looks_even(&["DOOR_Bay_L"]));
}
