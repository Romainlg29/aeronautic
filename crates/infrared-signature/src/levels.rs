//! How a byte stands for an area.

/// What the byte 1 stands for. The byte 0 is nothing at all, as a nozzle seen from ahead.
pub const LEAST_SQUARE_METERS: f64 = 1e-3;

/// 10^(1/40), a quarter of a decibel.
const QUARTER_DECIBEL: f64 = 1.059_253_725_177_288_9;

/// The square metres that each byte stands for, worked out by the compiler, as a
/// machine's own powers of ten differ in their last bits.
pub static SQUARE_METERS: [f32; 256] = square_meters();

const fn square_meters() -> [f32; 256] {
    let mut table = [0.0; 256];
    let mut level = 1;
    let mut area = LEAST_SQUARE_METERS;

    while level < 256 {
        table[level] = area as f32;
        area *= QUARTER_DECIBEL;
        level += 1;
    }

    table
}

pub fn encode_square_meters(square_meters: f32) -> u8 {
    let level = 40.0 * (f64::from(square_meters) / LEAST_SQUARE_METERS).log10() + 1.0;

    // A cast to a byte stops at 0 and 255
    level.round() as u8
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stands_within_three_parts_in_a_hundred() {
        for square_meters in [0.001f32, 0.02, 0.7, 3.0, 77.0, 2_000.0] {
            let read = SQUARE_METERS[encode_square_meters(square_meters) as usize];

            assert!((read / square_meters - 1.0).abs() < 0.03, "{square_meters}: {read}");
        }
    }

    #[test]
    fn stops_at_both_ends() {
        assert_eq!(SQUARE_METERS[usize::from(encode_square_meters(0.0))], 0.0);
        assert_eq!(encode_square_meters(f32::INFINITY), 255);
    }
}
