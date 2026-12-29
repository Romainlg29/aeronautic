//! Where along the span the lift is, for each thing that lifts.
use crate::planform::STRIPS;
use aeronautic_flight_data::Lifting;
use std::ops::{Index, IndexMut};

/// How often neighbours are evened out.
const EVENED: usize = 2;

/// The strips of one side, and then the rest of it: a canard, a tailplane, the fins.
pub type Strips = [f64; STRIPS + 1];

/// What pushes each strip of the right side up, over the dynamic pressure.
#[derive(Clone, Copy, Debug, Default)]
pub struct Spread([Strips; Lifting::COUNT]);

impl Index<Lifting> for Spread {
    type Output = Strips;

    fn index(&self, lifting: Lifting) -> &Strips {
        &self.0[lifting as usize]
    }
}

impl IndexMut<Lifting> for Spread {
    fn index_mut(&mut self, lifting: Lifting) -> &mut Strips {
        &mut self.0[lifting as usize]
    }
}

impl Spread {
    pub fn blend(&self, other: &Self, share: f64) -> Self {
        Self(std::array::from_fn(|lifting| {
            std::array::from_fn(|strip| {
                self.0[lifting][strip] * (1.0 - share) + other.0[lifting][strip] * share
            })
        }))
    }

    pub fn grow(&mut self, lifting: Lifting, times: f64) {
        for strip in &mut self[lifting] {
            *strip *= times;
        }
    }

    /// Evens out what the steps of a drawn leading edge make one strip gain on the next:
    /// each leaves a quarter to either neighbour that has any.
    pub fn even_out(&mut self, lifting: Lifting) {
        for _ in 0..EVENED {
            let before = self[lifting];
            let has = |strip: usize| strip < STRIPS && before[strip] > 0.0;

            for strip in (0..STRIPS).filter(|strip| has(*strip) && has(strip + 1)) {
                let moved = (before[strip] - before[strip + 1]) / 4.0;

                self[lifting][strip] -= moved;
                self[lifting][strip + 1] += moved;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evens_out_and_loses_nothing() {
        let mut spread = Spread::default();

        for (strip, lift) in spread[Lifting::Vortex][..STRIPS].iter_mut().enumerate().skip(5) {
            *lift = if strip % 2 == 0 { 1.0 } else { 3.0 };
        }

        let before: f64 = spread[Lifting::Vortex].iter().sum();

        spread.even_out(Lifting::Vortex);

        let after = spread[Lifting::Vortex];

        assert!((after.iter().sum::<f64>() - before).abs() < 1e-9);
        assert_eq!(after[4], 0.0);
        assert!(after[8..20].iter().all(|strip| (strip - 2.0).abs() < 0.1), "{after:?}");
    }
}
