//! The light that falls on an aircraft. The twin of `visualLight` in
//! `@aeronautic/signatures`, operation for operation, in 64 bits as the page's numbers are.

/// How many numbers say what light comes from where: spherical harmonics up to the second
/// order. A matt surface sends back next to nothing of finer ones.
pub const COEFFICIENTS: usize = 9;

/// How much each shape of light counts: the square of what makes a spherical harmonic of
/// it, times 4π.
const WEIGHTS: [f64; COEFFICIENTS] = [1.0, 3.0, 3.0, 3.0, 3.75, 3.75, 3.75, 3.75, 5.0];
const ONCE_AROUND: f64 = 4.0 * std::f64::consts::PI;

/// The shapes of light in the direction of a unit vector, each from -1 to 1.
pub fn shapes([x, y, z]: [f64; 3]) -> [f64; COEFFICIENTS] {
    [1.0, x, y, z, 2.0 * x * y, 2.0 * y * z, 2.0 * x * z, x * x - y * y, 1.5 * z * z - 0.5]
}

/// What light there is about an aircraft, in the files' frame (`from_gltf` turns a glTF's
/// into it).
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Surroundings {
    /// The way to the sun, or to the moon. Of any length but zero
    pub to_sun: [f32; 3],
    /// The way to the zenith. Of any length but zero
    pub up: [f32; 3],
    /// What falls on a plate that faces the sun: 100,000 lx high in a clear sky, 0 when it
    /// is down or behind clouds
    pub sun_lux: f64,
    /// How bright the sky is on average, cd/m²
    pub sky_nits: f64,
    /// How bright the ground, the sea or the clouds below are, cd/m²
    pub ground_nits: f64,
    /// How bright what is behind the aircraft is where the eye looks, cd/m²
    pub background_nits: f64,
}

impl Default for Surroundings {
    /// A clear day with the sun overhead, against the sky.
    fn default() -> Self {
        Self {
            to_sun: [0.0, 1.0, 0.0],
            up: [0.0, 1.0, 0.0],
            sun_lux: 100_000.0,
            sky_nits: 5_000.0,
            ground_nits: 3_000.0,
            background_nits: 5_000.0,
        }
    }
}

/// `Surroundings` made ready for `VisualSignature::look`: the same whoever looks, as long
/// as the background is.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Light {
    pub coefficients: [f64; COEFFICIENTS],
    /// How bright what is behind the aircraft is, cd/m²
    pub background_nits: f64,
}

impl Surroundings {
    pub fn light(&self) -> Light {
        let Self { sun_lux, sky_nits, ground_nits, background_nits, .. } = *self;
        let sun = shapes(unit(self.to_sun));
        let up = unit(self.up);
        let mut coefficients = [0.0; COEFFICIENTS];

        for ((coefficient, weight), sun) in coefficients.iter_mut().zip(WEIGHTS).zip(sun) {
            *coefficient = weight * sun_lux * sun / ONCE_AROUND;
        }
        // Two halves, each as bright all over
        coefficients[0] += (sky_nits + ground_nits) * 0.5;
        for (coefficient, up) in coefficients[1..4].iter_mut().zip(up) {
            *coefficient += (sky_nits - ground_nits) * 0.75 * up;
        }

        Light { coefficients, background_nits }
    }
}

fn unit(direction: [f32; 3]) -> [f64; 3] {
    let [x, y, z] = direction.map(f64::from);
    let length = (x * x + y * y + z * z).sqrt();

    [x / length, y / length, z / length]
}
