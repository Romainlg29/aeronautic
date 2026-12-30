use crate::{CollisionShape, Hull, MAGIC, STEPS, State, VERSION, Wheel};
use alloc::vec::Vec;

fn count(file: &mut Vec<u8>, count: usize) {
    file.extend(u16::try_from(count).expect("no more than a file can count").to_le_bytes());
}

fn numbers(file: &mut Vec<u8>, numbers: &[f32]) {
    file.extend(numbers.iter().flat_map(|number| number.to_le_bytes()));
}

fn name(file: &mut Vec<u8>, name: &str) {
    count(file, name.len());
    file.extend(name.as_bytes());
}

fn wheel(file: &mut Vec<u8>, wheel: &Wheel) {
    numbers(file, &wheel.at_meters);
    numbers(file, &[wheel.radius_meters, wheel.width_meters]);
    file.extend(wheel.tires.to_le_bytes());
}

fn hull(file: &mut Vec<u8>, hull: &Hull) {
    let mut least = [f32::INFINITY; 3];
    let mut most = [f32::NEG_INFINITY; 3];

    for (axis, at) in hull.vertices.iter().flat_map(|vertex| vertex.iter().enumerate()) {
        least[axis] = least[axis].min(*at);
        most[axis] = most[axis].max(*at);
    }

    let size: [f32; 3] = core::array::from_fn(|axis| most[axis] - least[axis]);

    numbers(file, &least);
    numbers(file, &size);
    count(file, hull.vertices.len());

    for vertex in &hull.vertices {
        for axis in 0..3 {
            let share = (vertex[axis] - least[axis]) / size[axis].max(f32::MIN_POSITIVE);

            // The nearest step, as there is no `round` without `std`
            file.extend(((share * STEPS + 0.5) as u16).to_le_bytes());
        }
    }

    count(file, hull.triangles.len());
    file.extend(hull.triangles.iter().flatten());
}

fn state(file: &mut Vec<u8>, state: &State, parts: &[&str]) {
    name(file, &state.name);
    count(file, state.points.len());

    for point in &state.points {
        numbers(file, &point.at_meters);
        count(file, parts.binary_search(&point.part.as_str()).expect("every part is among them"));
    }

    count(file, state.hulls.len());

    for each in &state.hulls {
        hull(file, each);
    }
}

impl CollisionShape {
    /// The file that `from_bytes` reads. A hull's corners are told to a 65535th of its size.
    ///
    /// # Panics
    ///
    /// If there is more of something than a file can count, 65535.
    pub fn to_bytes(&self) -> Vec<u8> {
        let mut file = Vec::from(MAGIC);
        let mut parts: Vec<&str> =
            self.states.iter().flat_map(|state| &state.points).map(|point| point.part.as_str()).collect();

        parts.sort_unstable();
        parts.dedup();
        file.extend(VERSION.to_le_bytes());
        numbers(
            &mut file,
            &[self.tail_strike_radians, self.wing_strike_radians].map(Option::unwrap_or_default),
        );
        count(&mut file, parts.len());

        for part in &parts {
            name(&mut file, part);
        }

        count(&mut file, self.wheels.len());

        for each in &self.wheels {
            wheel(&mut file, each);
        }

        count(&mut file, self.states.len());

        for each in &self.states {
            state(&mut file, each, &parts);
        }

        file
    }
}
