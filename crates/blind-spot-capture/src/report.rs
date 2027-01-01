//! What to tell who captures: how much a sensor sees, and which parts are in its way.
use crate::scene::{Scene, View};
use glam::Vec3;
use std::collections::BTreeMap;
use std::f32::consts::TAU;
use std::sync::Arc;

/// Directions all round, two degrees apart.
const DIRECTIONS: usize = 10_000;
/// 1 less the golden ratio's inverse.
const GOLDEN_TURN: f32 = 0.381_966;

/// How much of all directions a sensor sees, from 0 to 1.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Report {
    pub seen: f32,
    /// In its field of view, but behind the airframe
    pub hidden: f32,
    /// What it is behind and how much each hides, the most first: a part and its material
    pub parts: Vec<([Arc<str>; 2], f32)>,
}

impl Report {
    pub fn new(scene: &Scene, view: &View) -> Self {
        let mut report = Self::default();
        let mut parts: BTreeMap<[Arc<str>; 2], f32> = BTreeMap::new();
        let part = 1.0 / DIRECTIONS as f32;

        for along in (0..DIRECTIONS).map(all_round) {
            if view.sees(&scene.tree, along) {
                report.seen += part;
            } else if let Some(eye) = view.eyes.iter().find(|eye| eye.covers(along)) {
                report.hidden += part;
                if let Some(triangle) = nearest(scene, view, eye.place, along) {
                    *parts.entry(scene.parts[triangle as usize].clone()).or_default() += part;
                }
            }
        }
        report.parts = parts.into_iter().collect();
        report.parts.sort_by(|a, b| b.1.total_cmp(&a.1));

        report
    }
}

/// The first triangle that is in the way, past what the sensor sees through.
fn nearest(scene: &Scene, view: &View, mut from: Vec3, along: Vec3) -> Option<u32> {
    // Glass has two sides, and a pilot few panes ahead
    for _ in 0..32 {
        let hit = scene.tree.trace(from, along, f32::INFINITY)?;

        if view.hides[hit.triangle as usize] {
            return Some(hit.triangle);
        }
        from += along * (hit.distance + 1e-4);
    }

    None
}

/// Directions spread evenly over a sphere.
fn all_round(at: usize) -> Vec3 {
    let up = 1.0 - 2.0 * (at as f32 + 0.5) / DIRECTIONS as f32;
    let (sin, cos) = (TAU * (at as f32 * GOLDEN_TURN).fract()).sin_cos();
    let level = (1.0 - up * up).sqrt();

    Vec3::new(level * cos, up, level * sin)
}
