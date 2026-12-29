//! Shows what a `.infrared` file has, level all round the aircraft, at Mach 0.9 and 5 km:
//! `cargo run -p aeronautic-infrared-signature --example show_infrared -- jet.infrared`.
use aeronautic_infrared_signature::{Engine, Flying, InfraredSignature};
use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    let path = std::env::args().nth(1).ok_or("pass the path of a .infrared file")?;
    let bytes = std::fs::read(path)?;
    let aircraft = InfraredSignature::parse(&bytes)?;

    for (state, name) in aircraft.states().enumerate() {
        for (throttle, thrust) in [(1.0, "full dry thrust"), (1.1, "full reheat")] {
            let flying = Flying { mach: 0.9, air_kelvin: 255.7, pressure_ratio: 0.533, throttle };
            let heat = flying.heat(&Engine::default());

            println!("\n{name}, {thrust}, W/sr: all (skin, engine, plume)");
            print!("{:>10}", "off nose");
            for band in aircraft.bands() {
                print!(
                    "{:>30}",
                    format!("{} {}-{}", band.name, band.least_micrometers, band.greatest_micrometers)
                );
            }
            println!();
            for degrees in (0..=180).step_by(15) {
                let (z, x) = (degrees as f32).to_radians().sin_cos();

                print!("{:>10}", format!("{degrees}°"));
                for band in 0..aircraft.band_count() {
                    let look = aircraft.look(state, band, [-x, 0.0, z], &heat);
                    let parts = [
                        look.skin_watts_per_steradian,
                        look.engine_watts_per_steradian,
                        look.plume_watts_per_steradian,
                    ]
                    .map(|part| format!("{part:.0}"));

                    print!("{:>30}", format!("{:.0} ({})", look.watts_per_steradian, parts.join(", ")));
                }
                println!();
            }
        }
    }

    Ok(())
}
