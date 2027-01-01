//! From an aircraft's states to the bytes of a `.infrared` file.
use crate::bands::CaptureBand;
use crate::planck::radiances;
use crate::view::{Canvas, Scene, Seen};
use aeronautic_airframe::on_both_sides;
use aeronautic_infrared_signature::{Areas, Band, Contents, direction, encode};
use glam::{Vec2, Vec3};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

/// What to measure, and how finely.
#[derive(Clone, Debug, PartialEq)]
pub struct Settings {
    pub bands: Vec<CaptureBand>,
    /// Entries along a square's side
    pub side: usize,
    /// Views to an entry, along each side of what it stands for
    pub views_across: usize,
    /// The side of a cell of the picture
    pub cell_meters: f32,
    /// Measures the right side of a state that looks even too
    pub both_sides: bool,
}

/// Measures every entry of every state. One whose sides differ takes twice as long, and
/// makes the file twice as large.
pub fn capture(scenes: &[Scene], names: &[&str], settings: &Settings) -> Vec<u8> {
    let bands: Vec<Band> = settings
        .bands
        .iter()
        .map(|band| Band {
            name: &band.name,
            least_micrometers: band.micrometers[0],
            greatest_micrometers: band.micrometers[1],
        })
        .collect();
    let tables: Vec<_> = settings.bands.iter().map(|band| radiances(band.micrometers)).collect();
    let evens: Vec<bool> = scenes.iter().map(|scene| !settings.both_sides && scene.is_even()).collect();
    let is_symmetric = evens.iter().all(|is_even| *is_even);
    let square = settings.side * settings.side;
    let mut areas = Vec::new();

    for ((scene, name), is_even) in scenes.iter().zip(names).zip(evens) {
        if !is_even && !settings.both_sides {
            eprintln!("{name}: its two sides differ, so both are measured");
        }
        let measured = measure(scene, settings, square * if is_even { 1 } else { 2 });
        let is_copied = is_even && !is_symmetric;

        areas.extend(if is_copied { on_both_sides(&measured, square) } else { measured });
    }

    encode(&Contents {
        side: settings.side,
        is_symmetric,
        bands: &bands,
        radiances: &tables,
        states: names,
        areas: &areas,
    })
}

/// By band, square, row and column.
fn measure(scene: &Scene, settings: &Settings, entries: usize) -> Vec<Areas> {
    let next = AtomicUsize::new(0);
    let work = || {
        let mut canvas = Canvas::new(settings.cell_meters, settings.bands.len());
        let mut done = Vec::new();

        loop {
            let entry = next.fetch_add(1, Ordering::Relaxed);

            if entry >= entries {
                return done;
            }
            done.push((entry, measure_entry(scene, settings, entry, &mut canvas)));
        }
    };
    let mut areas = vec![Areas::default(); entries * settings.bands.len()];

    thread::scope(|scope| {
        let workers = thread::available_parallelism().map_or(1, usize::from);
        let workers: Vec<_> = (0..workers).map(|_| scope.spawn(work)).collect();

        for (entry, seen) in workers.into_iter().flat_map(|worker| worker.join().expect("a worker's views")) {
            for (band, [dry_plume, reheat_plume]) in seen.plumes.iter().copied().enumerate() {
                areas[band * entries + entry] =
                    Areas { skin: seen.skin, engine: seen.engine, dry_plume, reheat_plume };
            }
        }
    });

    areas
}

/// The mean of some views, spread over the square halfway to the entry's neighbours.
fn measure_entry(scene: &Scene, settings: &Settings, entry: usize, canvas: &mut Canvas) -> Seen {
    let Settings { side, views_across, .. } = *settings;
    let step = 2.0 / (side - 1) as f32;
    let square = side * side;
    let middle = Vec2::new((entry % side) as f32, (entry % square / side) as f32) * step - 1.0;
    let views = views_across * views_across;
    let part = 1.0 / views as f32;
    let mut mean = Seen { plumes: vec![[0.0; 2]; settings.bands.len()], ..Seen::default() };

    for view in 0..views {
        let shift = scattered(entry * views + view);
        let at = Vec2::new((view % views_across) as f32, (view / views_across) as f32);
        let place = middle + ((at + 0.5) / views_across as f32 - 0.5) * step;
        let mirror = if entry >= square { -1.0 } else { 1.0 };
        let toward = Vec3::from(direction(place.to_array())) * Vec3::new(1.0, 1.0, mirror);
        let seen = canvas.look(scene, toward, shift);

        mean.skin += seen.skin * part;
        mean.engine += seen.engine * part;
        for (mean, seen) in mean.plumes.iter_mut().flatten().zip(seen.plumes.iter().flatten()) {
            *mean += seen * part;
        }
    }

    mean
}

/// Places from 0 to 1 that fill a square evenly, however many there are (Roberts's R2).
fn scattered(at: usize) -> Vec2 {
    let place =
        [0.754_877_666_246_693, 0.569_840_290_998_053].map(|step: f64| (at as f64 * step).fract() as f32);

    Vec2::from(place)
}
