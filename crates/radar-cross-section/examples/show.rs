//! Shows what a `.rcs` file has, level all round the aircraft:
//! `cargo run --example show -- jet.rcs`.
use aeronautic_radar_cross_section::RadarCrossSection;
use std::error::Error;

fn main() -> Result<(), Box<dyn Error>> {
    let path = std::env::args().nth(1).ok_or("pass the path of a .rcs file")?;
    let bytes = std::fs::read(path)?;
    let aircraft = RadarCrossSection::parse(&bytes)?;

    for (state, name) in aircraft.states().enumerate() {
        println!("\n{name}, dBsm (flicker)");
        print!("{:>10}", "off nose");
        for band in aircraft.bands() {
            print!("{:>16}", format!("{} {}-{}", band.name, band.least_gigahertz, band.greatest_gigahertz));
        }
        println!();
        for degrees in (0..=180).step_by(10) {
            let (z, x) = (degrees as f32).to_radians().sin_cos();

            print!("{:>10}", format!("{degrees}°"));
            for band in 0..aircraft.band_count() {
                let look = aircraft.look(state, band, [-x, 0.0, z]);
                let decibels = 10.0 * look.square_meters.log10();

                print!("{:>16}", format!("{decibels:.1} ({:.1})", look.fluctuation));
            }
            println!();
        }
    }

    Ok(())
}
