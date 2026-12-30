//! Shows what a `.visual` file has, level all round the aircraft and from above and below, on a clear
//! day: `cargo run -p aeronautic-visual-signature --example show_visual -- jet.visual`.
use aeronautic_visual_signature::{Eye, Surroundings, VisualSignature};
use std::error::Error;
use std::hint::black_box;
use std::time::Instant;

fn main() -> Result<(), Box<dyn Error>> {
    let path = std::env::args().nth(1).ok_or("pass the path of a .visual file")?;
    let bytes = std::fs::read(path)?;
    let aircraft = VisualSignature::parse(&bytes)?;
    let eye = Eye { visibility_meters: 30_000.0, ..Eye::default() };
    // Halfway up, on the left
    let light = Surroundings { to_sun: [0.0, 1.0, 1.0], ..Surroundings::default() }.light();
    let level = (0..=180).step_by(15).map(|degrees| {
        let (z, x) = (degrees as f32).to_radians().sin_cos();

        (format!("{degrees}°"), [-x, 0.0, z])
    });
    let sides: Vec<_> =
        level.chain([("above".into(), [0.0, 1.0, 0.0]), ("below".into(), [0.0, -1.0, 0.0])]).collect();

    for (state, name) in aircraft.states().enumerate() {
        println!("\n{name}, the sun on its left, seen in a visibility of 30 km");
        println!(
            "{:>10}{:>10}{:>10}{:>18}{:>18}",
            "off nose", "m²", "contrast", "looked at, km", "found a second"
        );
        for (side, toward) in &sides {
            let look = aircraft.look(state, *toward, &light);
            let found = 1.0 - (-look.search_rate(&eye, 4_000.0)).exp();

            println!(
                "{side:>10}{:>10.1}{:>10.2}{:>18.1}{:>18}",
                look.square_meters,
                look.contrast(),
                look.detection_range_meters(&eye) / 1_000.0,
                format!("{:.1} % at 4 km", found * 100.0)
            );
        }
    }
    let time = |what: &str, work: &dyn Fn(f32) -> f64| {
        let started = Instant::now();
        let sum: f64 = (0..1_000_000).map(|at| work(at as f32 * 1e-3)).sum();

        println!("{what}: {:.0} ns ({sum:.0})", started.elapsed().as_secs_f64() * 1e3);
    };
    let side = |at: f32| [at.sin(), 0.3, at.cos()];

    println!();
    time("a look", &|at| aircraft.look(0, black_box(side(at)), &light).candelas);
    time("a look, and whether it is seen", &|at| {
        f64::from(aircraft.look(0, black_box(side(at)), &light).is_seen_from(&eye, 9_000.0))
    });
    time("a look and its range", &|at| {
        aircraft.look(0, black_box(side(at)), &light).detection_range_meters(&eye)
    });

    Ok(())
}
