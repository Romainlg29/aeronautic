//! Draws what each sensor of a `.blind` file sees, as a map of all directions:
//! `cargo run -p aeronautic-blind-spots --example show_blind_spots -- jet.blind`.
use aeronautic_blind_spots::BlindSpots;
use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    let path = std::env::args().nth(1).ok_or("pass the path of a .blind file")?;
    let bytes = std::fs::read(path)?;
    let aircraft = BlindSpots::parse(&bytes)?;

    println!("# is hidden, . is seen. The nose is in the middle, the left wing left of it");
    for (state, state_name) in aircraft.states().enumerate() {
        for (number, sensor) in aircraft.sensors().enumerate() {
            println!("\n{state_name}, {}, at {:.2?} m aft, up and left", sensor.name, sensor.place_meters);
            for elevation in (-90..=90).rev().step_by(10) {
                let row: String = (-180..=180)
                    .step_by(5)
                    .map(|right| {
                        let sees = aircraft.sees(state, number, toward(elevation as f32, right as f32));

                        if sees { '.' } else { '#' }
                    })
                    .collect();

                println!("{elevation:>4}° {row}");
            }
        }
    }

    Ok(())
}

fn toward(elevation_degrees: f32, right_degrees: f32) -> [f32; 3] {
    let (up, level) = elevation_degrees.to_radians().sin_cos();
    let (right, ahead) = right_degrees.to_radians().sin_cos();

    [-ahead * level, up, -right * level]
}
