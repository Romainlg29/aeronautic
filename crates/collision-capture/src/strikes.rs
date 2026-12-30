//! How far an aircraft standing on its wheels can turn until something else touches.
use aeronautic_collision_shape::{Point, Wheel};

/// A wheel this much of its radius off the middle is one of a pair.
const TO_THE_SIDE: f32 = 0.5;

/// How far a point that is `out` and `up` from an axle goes round it until it is on the
/// ground that a wheel of this radius rolls on.
fn turn_until_down(out: f32, up: f32, radius: f32) -> f32 {
    let away = out.hypot(up);

    // Less than a radius away it is within the wheel
    if away <= radius { f32::INFINITY } else { (-radius / away).acos() - out.atan2(up) }
}

fn least(angles: impl Iterator<Item = f32>) -> Option<f32> {
    angles.filter(|angle| *angle > 0.0).min_by(f32::total_cmp).filter(|angle| angle.is_finite())
}

/// How far the nose comes up until the tail strikes, and how far it banks until a wing or
/// what hangs from it does. `None` for a tail-dragger's nose, or without a pair of wheels.
pub fn strikes(points: &[Point], wheels: &[Wheel]) -> [Option<f32>; 2] {
    let pairs = || wheels.iter().filter(|wheel| wheel.at_meters[0].abs() > wheel.radius_meters * TO_THE_SIDE);
    let Some(aft) = pairs().max_by(|one, two| one.at_meters[2].total_cmp(&two.at_meters[2])) else {
        return [None, None];
    };
    let out = pairs().max_by(|one, two| one.at_meters[0].total_cmp(&two.at_meters[0])).unwrap_or(aft);
    let is_tail_dragger =
        wheels.iter().any(|wheel| wheel.at_meters[2] > aft.at_meters[2] + aft.radius_meters);
    let along = |axis: usize, wheel: &Wheel| {
        let wheel = *wheel;

        least(points.iter().map(move |point| (point.at_meters, wheel)).filter_map(move |(at, wheel)| {
            let away = at[axis] - wheel.at_meters[axis];

            (away > 0.0).then(|| turn_until_down(away, at[1] - wheel.at_meters[1], wheel.radius_meters))
        }))
    };

    [if is_tail_dragger { None } else { along(2, aft) }, along(0, out)]
}

#[cfg(test)]
mod tests {
    use super::*;

    fn wheel(x: f32, z: f32) -> Wheel {
        Wheel { at_meters: [x, -2.0, z], radius_meters: 0.5, width_meters: 0.2, tires: 1 }
    }

    fn point(at_meters: [f32; 3]) -> Point {
        Point { at_meters, part: "Tail".into() }
    }

    #[test]
    fn turns_until_the_tail_and_the_wing_are_down() {
        let points = [point([0.0, -1.0, 8.0]), point([7.0, 0.0, 1.0]), point([-7.0, 0.0, 1.0])];
        let [tail, wing] = strikes(&points, &[wheel(0.0, -6.0), wheel(-2.0, 1.0), wheel(2.0, 1.0)]);

        for (angle, out, up) in [(tail.unwrap(), 7.0_f32, 1.0), (wing.unwrap(), 5.0, 2.0)] {
            // Turned so far, it is as low as the bottom of the wheel
            assert!((up * angle.cos() - out * angle.sin() + 0.5).abs() < 1e-5, "{angle}");
        }
    }

    #[test]
    fn has_no_tail_strike_on_a_tail_wheel() {
        let points = [point([0.0, -1.0, 8.0])];

        assert_eq!(strikes(&points, &[wheel(-1.0, -1.0), wheel(1.0, -1.0), wheel(0.0, 6.0)])[0], None);
        assert_eq!(strikes(&points, &[]), [None, None]);
    }
}
