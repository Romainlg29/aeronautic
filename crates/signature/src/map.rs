//! Half of all directions on a square: a hemisphere's octahedron, turned by 45°. The
//! left half of the aircraft, z ≥ 0, fills the square, and the plane between the halves
//! is its rim. Nose, back, tail and belly are its corners, and the left side its middle.

/// Where a direction is on its square, from -1 to 1 each way. The direction may have
/// any length but zero.
pub fn place([x, y, z]: [f32; 3]) -> [f32; 2] {
    let scale = 1.0 / (x.abs() + y.abs() + z.abs());

    [(x + y) * scale, (x - y) * scale]
}

/// The unit vector of a place on the square of the left half. A place a little past the
/// rim is a direction a little to the right.
pub fn direction([u, v]: [f32; 2]) -> [f32; 3] {
    let (x, y) = ((u + v) * 0.5, (u - v) * 0.5);
    let z = 1.0 - x.abs() - y.abs();
    let length = (x * x + y * y + z * z).sqrt();

    [x / length, y / length, z / length]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn has_nose_back_tail_and_belly_in_its_corners() {
        assert_eq!(place([-1.0, 0.0, 0.0]), [-1.0, -1.0]);
        assert_eq!(place([0.0, 3.0, 0.0]), [1.0, -1.0]);
        assert_eq!(place([1.0, 0.0, 0.0]), [1.0, 1.0]);
        assert_eq!(place([0.0, -1.0, 0.0]), [-1.0, 1.0]);
        assert_eq!(place([0.0, 0.0, 1.0]), [0.0, 0.0]);
    }

    #[test]
    fn comes_back_to_the_same_place() {
        for at in 0..400 {
            let there = [(at % 20) as f32 / 9.5 - 1.0, (at / 20) as f32 / 9.5 - 1.0];
            let back = place(direction(there));

            assert!((back[0] - there[0]).abs() < 1e-5 && (back[1] - there[1]).abs() < 1e-5, "{there:?}");
        }
    }
}
