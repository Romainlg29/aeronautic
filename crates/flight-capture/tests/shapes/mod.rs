//! Bodies and wings to build an aircraft of.
use aeronautic_flight_capture::Triangle;
use glam::{DVec2, DVec3};
use std::f64::consts::TAU;

/// Triangles over a surface told by two shares, 0 to 1.
fn surface(columns: usize, rows: usize, at: impl Fn(f64, f64) -> DVec3) -> Vec<Triangle> {
    let corner = |column: usize, row: usize| at(column as f64 / columns as f64, row as f64 / rows as f64);

    (0..columns * rows)
        .flat_map(|index| {
            let (column, row) = (index / rows, index % rows);
            let [one, two, three, four] =
                [(0, 0), (1, 0), (1, 1), (0, 1)].map(|(over, up)| corner(column + over, row + up));

            [[one, two, three], [one, three, four]]
        })
        .collect()
}

/// A body `length` long, closed flat behind. `section` is how wide and how high it is on
/// either side of the middle so far aft, and how high the middle is.
pub fn body(length: f64, section: impl Fn(f64) -> [f64; 3]) -> Vec<Triangle> {
    let round = |aft: f64, share: f64, turn: f64| {
        let [wide, high, middle] = section(aft);
        let on = DVec2::from_angle(turn * TAU) * DVec2::new(wide, high) * share;

        DVec3::new(on.x, on.y + middle, aft)
    };
    let mut triangles = surface(150, 64, |along, turn| round(along * length, 1.0, turn));

    triangles.extend(surface(6, 64, |share, turn| round(length, share, turn)));

    triangles
}

/// A wing of `thick` its chord, from `out[0]` to `out[1]` metres out. `edges` is where its
/// chord starts and ends so far out, and `place` puts it on the aircraft from how far out,
/// how high and how far aft.
pub fn wing(
    out: [f64; 2],
    thick: f64,
    edges: impl Fn(f64) -> [f64; 2],
    place: impl Fn(DVec3) -> DVec3,
) -> Vec<Triangle> {
    [1.0, -1.0]
        .into_iter()
        .flat_map(|side| {
            surface(60, 24, |span, along| {
                let across = out[0] + (out[1] - out[0]) * span;
                let [leading, trailing] = edges(across);
                let chord = trailing - leading;
                let high = side * 2.0 * thick * chord * along * (1.0 - along);

                place(DVec3::new(across, high, leading + chord * along))
            })
        })
        .collect()
}
