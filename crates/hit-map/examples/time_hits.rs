//! Times the lookups of a `.hitmap` file:
//! `cargo run --release -p aeronautic-hit-map --example time_hits -- jet.hitmap`.
use aeronautic_hit_map::{Burst, HitMap};
use std::error::Error;
use std::hint::black_box;
use std::time::Instant;

const WAYS: usize = 200_000;
const BURSTS: usize = 2_000;

fn main() -> Result<(), Box<dyn Error>> {
    let path = std::env::args().nth(1).ok_or("pass the path of a .hitmap file")?;
    let bytes = std::fs::read(path)?;
    let started = Instant::now();
    let map = HitMap::parse(&bytes)?;

    println!("read in {:.1} µs", started.elapsed().as_secs_f64() * 1e6);
    let (least, greatest) = map.bounds();
    let mut seed = 1u32;
    let mut next = || {
        seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        f64::from(seed >> 8) / f64::from(1 << 24)
    };
    let ways: Vec<_> = (0..WAYS)
        .map(|_| {
            let through: [f64; 3] =
                std::array::from_fn(|axis| least[axis] + (greatest[axis] - least[axis]) * next());
            let along = [next() - 0.5, next() - 0.5, next() - 0.5];

            [-60.0, 60.0].map(|by: f64| std::array::from_fn(|axis| through[axis] + along[axis] * by))
        })
        .collect();
    let started = Instant::now();
    let hits = ways.iter().filter(|[from, to]| black_box(map.trace(0, *from, *to, None)).is_some()).count();

    println!("{:.0} ns a way, {hits} of {WAYS} hit", started.elapsed().as_secs_f64() * 1e9 / WAYS as f64);
    let mut tally = vec![0.0; map.parts().len()];
    let started = Instant::now();

    for [from, to] in &ways[..BURSTS] {
        let at = std::array::from_fn(|axis| from[axis] * 0.6 + to[axis] * 0.4);

        map.burst(0, at, &Burst::default(), black_box(&mut tally));
    }
    println!("{:.1} µs a burst", started.elapsed().as_secs_f64() * 1e6 / BURSTS as f64);
    let started = Instant::now();

    for [from, to] in &ways[..BURSTS] {
        let at = std::array::from_fn(|axis| from[axis] * 0.6 + to[axis] * 0.4);

        map.burst(0, at, &Burst { depth_meters: 1.0, ..Burst::default() }, black_box(&mut tally));
    }
    println!("{:.1} µs a burst 1 m deep", started.elapsed().as_secs_f64() * 1e6 / BURSTS as f64);

    Ok(())
}
