//! What a blackbody shines.
use aeronautic_infrared_signature::{RADIANCES, STEP_KELVIN};

/// 2hc², W µm⁴/(m² sr), and hc/k, µm K, for wavelengths in micrometres.
const FIRST: f64 = 1.191_042_972e8;
const SECOND: f64 = 14_387.768_775;

/// How many slices a band is added up in.
const SLICES: u32 = 256;

/// A blackbody's radiance between two wavelengths, W/(m² sr).
pub fn radiance([least, greatest]: [f32; 2], kelvin: f64) -> f64 {
    if kelvin <= 0.0 {
        return 0.0;
    }
    let step = f64::from(greatest - least) / f64::from(SLICES);

    (0..SLICES)
        .map(|slice| {
            let micrometers = f64::from(least) + (f64::from(slice) + 0.5) * step;

            FIRST / micrometers.powi(5) / (SECOND / (micrometers * kelvin)).exp_m1()
        })
        .sum::<f64>()
        * step
}

/// It at each temperature that the file has.
pub fn radiances(micrometers: [f32; 2]) -> [f32; RADIANCES] {
    std::array::from_fn(|at| radiance(micrometers, at as f64 * f64::from(STEP_KELVIN)) as f32)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn adds_up_to_stefan_and_boltzmann() {
        let all: f64 = [[0.3, 1.0], [1.0, 3.0], [3.0, 10.0], [10.0, 40.0], [40.0, 1_000.0]]
            .into_iter()
            .map(|band| radiance(band, 1_000.0))
            .sum();

        assert!((all / (5.670_374e-8 * 1e12 / std::f64::consts::PI) - 1.0).abs() < 1e-3, "{all}");
    }

    #[test]
    fn has_the_share_of_a_band_that_tables_have() {
        // From 3 to 5 µm at 1000 K: 0.6337 - 0.2732 of the whole
        let share = radiance([3.0, 5.0], 1_000.0) / (5.670_374e-8 * 1e12 / std::f64::consts::PI);

        assert!((share - 0.3605).abs() < 1e-3, "{share}");
    }
}
