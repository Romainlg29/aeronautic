//! How a byte stands for a cross-section and for a fluctuation.

/// What the byte 0 stands for. Below, an aircraft is out of any radar's reach.
pub const LEAST_DECIBELS: f32 = -60.0;
pub const STEP_DECIBELS: f32 = 0.5;
pub const FLUCTUATION_STEPS: f32 = 64.0;

/// 10^(1/20), half a decibel.
const HALF_DECIBEL: f64 = 1.122_018_454_301_963_3;

/// The square metres that each byte stands for, worked out by the compiler, as a
/// machine's own powers of ten differ in their last bits.
pub static SQUARE_METERS: [f32; 256] = square_meters();

const fn square_meters() -> [f32; 256] {
    let mut table = [0.0; 256];
    let mut level = 0;
    let mut power = 1e-6;

    while level < 256 {
        table[level] = power as f32;
        power *= HALF_DECIBEL;
        level += 1;
    }

    table
}

pub fn encode_square_meters(square_meters: f32) -> u8 {
    let decibels = 10.0 * square_meters.max(1e-12).log10();

    // A cast to a byte stops at 0 and 255
    ((decibels - LEAST_DECIBELS) / STEP_DECIBELS).round() as u8
}

pub fn encode_fluctuation(fluctuation: f32) -> u8 {
    (fluctuation * FLUCTUATION_STEPS).round() as u8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stands_within_a_quarter_of_a_decibel() {
        for decibels in [-59.9f32, -20.0, 0.0, 13.3, 60.0] {
            let square_meters = 10f32.powf(decibels / 10.0);
            let read = SQUARE_METERS[encode_square_meters(square_meters) as usize];

            assert!((10.0 * (read / square_meters).log10()).abs() <= 0.26, "{decibels}: {read}");
        }
    }

    #[test]
    fn stops_at_both_ends() {
        assert_eq!(encode_square_meters(0.0), 0);
        assert_eq!(encode_square_meters(f32::INFINITY), 255);
        assert_eq!(encode_fluctuation(9.0), 255);
    }
}
