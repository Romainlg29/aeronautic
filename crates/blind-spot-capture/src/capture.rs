//! From an aircraft's states to the bytes of a `.blind` file.
use crate::scene::Scene;
use aeronautic_blind_spots::{CLEAR, Contents, Sensor, direction, encode};
use glam::{Vec2, Vec3};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

/// Of a sensor's directions: the left half, and the right.
const SQUARES: usize = 2;

/// How finely to look.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Settings {
    /// Entries along a square's side
    pub side: usize,
    /// Rays to an entry, along each side of what it stands for
    pub rays_across: usize,
}

/// Looks along every entry of every sensor in every state, on all cores.
pub fn capture(scenes: &[Scene], states: &[&str], sensors: &[&str], settings: &Settings) -> Vec<u8> {
    let side = settings.side;
    let rows = scenes.len() * sensors.len() * SQUARES * side;
    let next = AtomicUsize::new(0);
    let work = || {
        let mut done = Vec::new();

        loop {
            let row = next.fetch_add(1, Ordering::Relaxed);

            if row >= rows {
                return done;
            }
            done.push((row, measure_row(scenes, sensors.len(), settings, row)));
        }
    };
    let mut levels = vec![0; rows * side];

    thread::scope(|scope| {
        let workers = thread::available_parallelism().map_or(1, usize::from);
        let workers: Vec<_> = (0..workers).map(|_| scope.spawn(work)).collect();

        for (row, found) in workers.into_iter().flat_map(|worker| worker.join().expect("a worker's rows")) {
            levels[row * side..][..side].copy_from_slice(&found);
        }
    });
    let sensors: Vec<Sensor> = sensors
        .iter()
        .enumerate()
        .map(|(at, name)| {
            // Where the first state that has it puts it
            let place = scenes.iter().find_map(|scene| scene.views[at].middle()).unwrap_or_default();

            Sensor { name, place_meters: place.to_array() }
        })
        .collect();

    encode(&Contents { side, sensors: &sensors, states, levels: &levels })
}

fn measure_row(scenes: &[Scene], sensors: usize, settings: &Settings, row: usize) -> Vec<u8> {
    let Settings { side, rays_across } = *settings;
    let (square, row) = (row / side, row % side);
    let (view, mirror) = (square / SQUARES, if square % SQUARES == 0 { 1.0 } else { -1.0 });
    let scene = &scenes[view / sensors];
    let view = &scene.views[view % sensors];
    let step = 2.0 / (side - 1) as f32;
    let rays = rays_across * rays_across;

    (0..side)
        .map(|column| {
            let middle = Vec2::new(column as f32, row as f32) * step - 1.0;
            let seen = (0..rays)
                .filter(|ray| {
                    let at = Vec2::new((ray % rays_across) as f32, (ray / rays_across) as f32);
                    let place = middle + ((at + 0.5) / rays_across as f32 - 0.5) * step;
                    let along = Vec3::from(direction(place.to_array())) * Vec3::new(1.0, 1.0, mirror);

                    view.sees(&scene.tree, along)
                })
                .count();

            ((seen * usize::from(CLEAR) * 2 + rays) / (2 * rays)) as u8
        })
        .collect()
}
