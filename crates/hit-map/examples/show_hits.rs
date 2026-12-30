//! Shows how much of each part of a `.hitmap` file is seen from each side:
//! `cargo run -p aeronautic-hit-map --example show_hits -- jet.hitmap`.
use aeronautic_hit_map::HitMap;
use std::error::Error;

const SIDES: [(&str, [f64; 3]); 6] = [
    ("-z", [0.0, 0.0, -1.0]),
    ("+z", [0.0, 0.0, 1.0]),
    ("-x", [-1.0, 0.0, 0.0]),
    ("+x", [1.0, 0.0, 0.0]),
    ("+y", [0.0, 1.0, 0.0]),
    ("-y", [0.0, -1.0, 0.0]),
];

fn main() -> Result<(), Box<dyn Error>> {
    let path = std::env::args().nth(1).ok_or("pass the path of a .hitmap file")?;
    let bytes = std::fs::read(path)?;
    let map = HitMap::parse(&bytes)?;

    for (state, name) in map.states().enumerate() {
        let seen = SIDES.map(|(_, toward)| {
            let mut areas = vec![0.0; map.parts().len()];

            map.exposed_square_meters(state, toward, 40_000, &mut areas);
            areas
        });

        println!("\n{name}: square metres seen from each side, in cells of {:.3} m", map.cell_meters());
        println!("{:>24}{}", "", SIDES.map(|(side, _)| format!("{side:>8}")).concat());
        for (part, name) in map.parts().enumerate() {
            println!("{name:>24}{}", seen.each_ref().map(|areas| format!("{:>8.2}", areas[part])).concat());
        }
    }

    Ok(())
}
