use std::str::FromStr;

pub const METERS_PER_SECOND_OF_LIGHT: f32 = 299_792_458.0;

/// The letters of IEEE 521, in gigahertz.
const LETTERS: [(&str, f32, f32); 7] = [
    ("L", 1.0, 2.0),
    ("S", 2.0, 4.0),
    ("C", 4.0, 8.0),
    ("X", 8.0, 12.0),
    ("Ku", 12.0, 18.0),
    ("K", 18.0, 27.0),
    ("Ka", 27.0, 40.0),
];

/// The frequencies to measure at.
#[derive(Clone, Debug, PartialEq)]
pub struct CaptureBand {
    pub name: String,
    pub least_gigahertz: f32,
    pub greatest_gigahertz: f32,
}

impl CaptureBand {
    pub fn shortest_wave_meters(&self) -> f32 {
        METERS_PER_SECOND_OF_LIGHT / (self.greatest_gigahertz * 1e9)
    }

    /// The wave number, in radians a metre, `part` of the way through the band.
    pub fn wave_number(&self, part: f32) -> f32 {
        let gigahertz = self.least_gigahertz + (self.greatest_gigahertz - self.least_gigahertz) * part;

        std::f32::consts::TAU * gigahertz * 1e9 / METERS_PER_SECOND_OF_LIGHT
    }
}

impl FromStr for CaptureBand {
    type Err = String;

    /// A letter, as `X`, or a name and its gigahertz, as `search:2.9-3.1`.
    fn from_str(text: &str) -> Result<Self, String> {
        if let Some((name, least, greatest)) = LETTERS.into_iter().find(|(name, ..)| *name == text) {
            return Ok(Self { name: name.into(), least_gigahertz: least, greatest_gigahertz: greatest });
        }
        let parts = text.split_once(':').and_then(|(name, range)| {
            let (least, greatest) = range.split_once('-')?;

            Some((name, least.parse::<f32>().ok()?, greatest.parse::<f32>().ok()?))
        });

        match parts {
            Some((name, least, greatest))
                if (1..=8).contains(&name.len()) && least > 0.0 && greatest >= least =>
            {
                Ok(Self { name: name.into(), least_gigahertz: least, greatest_gigahertz: greatest })
            }
            _ => Err(format!(
                "{text:?} is no band. Pass L, S, C, X, Ku, K or Ka, or a name of up to 8 letters and its gigahertz, as search:2.9-3.1"
            )),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_letters_and_takes_others() {
        assert_eq!("X".parse::<CaptureBand>().unwrap().greatest_gigahertz, 12.0);
        assert_eq!("search:2.9-3.1".parse::<CaptureBand>().unwrap().least_gigahertz, 2.9);
        for wrong in ["Q", "search", "a:3-2", "too long a name:1-2", ":1-2"] {
            assert!(wrong.parse::<CaptureBand>().is_err(), "{wrong}");
        }
    }

    #[test]
    fn has_three_centimetres_to_a_wave_of_ten_gigahertz() {
        let band: CaptureBand = "one:10-10".parse().unwrap();

        assert!((band.shortest_wave_meters() - 0.03).abs() < 1e-4);
        assert!((band.wave_number(0.5) - 209.58).abs() < 0.01);
    }
}
