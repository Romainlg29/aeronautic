//! From an aircraft's states to the bytes of a `.visual` file.
use crate::skin::Skin;
use crate::view::Canvas;
use aeronautic_visual_signature::{Contents, Shown, direction, encode};
use glam::{Vec2, Vec3};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;

/// How finely to measure.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Settings {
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
pub fn capture(skins: &[Skin], names: &[&str], settings: &Settings) -> Vec<u8> {
    let evens: Vec<bool> = skins.iter().map(|skin| !settings.both_sides && skin.is_even()).collect();
    let is_symmetric = evens.iter().all(|is_even| *is_even);
    let square = settings.side * settings.side;
    let mut shown = Vec::new();

    for ((skin, name), is_even) in skins.iter().zip(names).zip(evens) {
        if !is_even && !settings.both_sides {
            eprintln!("{name}: its two sides differ, so both are measured");
        }
        let measured = measure(skin, settings, square * if is_even { 1 } else { 2 });
        // The other states have a right side in the file, so this one gets one too
        let right: Vec<_> = if is_even && !is_symmetric {
            measured.iter().map(|shown| shown.mirrored()).collect()
        } else {
            Vec::new()
        };

        shown.extend(measured);
        shown.extend(right);
    }

    encode(&Contents { side: settings.side, is_symmetric, states: names, shown: &shown })
}

/// By square, row and column.
fn measure(skin: &Skin, settings: &Settings, entries: usize) -> Vec<Shown> {
    let next = AtomicUsize::new(0);
    let work = || {
        let mut canvas = Canvas::new(settings.cell_meters);
        let mut done = Vec::new();

        loop {
            let entry = next.fetch_add(1, Ordering::Relaxed);

            if entry >= entries {
                return done;
            }
            done.push((entry, measure_entry(skin, settings, entry, &mut canvas)));
        }
    };
    let mut shown = vec![Shown::default(); entries];

    thread::scope(|scope| {
        let workers = thread::available_parallelism().map_or(1, usize::from);
        let workers: Vec<_> = (0..workers).map(|_| scope.spawn(work)).collect();

        for (entry, seen) in workers.into_iter().flat_map(|worker| worker.join().expect("a worker's views")) {
            shown[entry] = seen;
        }
    });

    shown
}

/// The mean of some views, spread over the square halfway to the entry's neighbours.
fn measure_entry(skin: &Skin, settings: &Settings, entry: usize, canvas: &mut Canvas) -> Shown {
    let Settings { side, views_across, .. } = *settings;
    let step = 2.0 / (side - 1) as f32;
    let square = side * side;
    let middle = Vec2::new((entry % side) as f32, (entry % square / side) as f32) * step - 1.0;
    let views = views_across * views_across;
    let part = 1.0 / views as f32;
    let mirror = if entry >= square { -1.0 } else { 1.0 };
    let mut mean = Shown::default();

    for view in 0..views {
        let at = Vec2::new((view % views_across) as f32, (view / views_across) as f32);
        let place = middle + ((at + 0.5) / views_across as f32 - 0.5) * step;
        let toward = Vec3::from(direction(place.to_array())) * Vec3::new(1.0, 1.0, mirror);
        let seen = canvas.look(skin, toward, scattered(entry * views + view));

        mean.square_meters += seen.square_meters * part;
        for (mean, seen) in mean.returned.iter_mut().zip(seen.returned) {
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
