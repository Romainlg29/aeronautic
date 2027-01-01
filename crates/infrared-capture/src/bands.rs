use std::str::FromStr;

/// The windows of the air that seekers look through, in micrometres.
const WINDOWS: [(&str, f32, f32); 3] = [("SWIR", 1.9, 2.9), ("MWIR", 3.0, 5.0), ("LWIR", 8.0, 12.0)];

/// The wavelengths to measure in.
#[derive(Clone, Debug, PartialEq)]
pub struct CaptureBand {
    pub name: String,
    pub micrometers: [f32; 2],
}

impl CaptureBand {
    /// The air's three windows.
    pub fn all() -> Vec<Self> {
        WINDOWS
            .map(|(name, least, greatest)| Self { name: name.into(), micrometers: [least, greatest] })
            .into()
    }
}

impl FromStr for CaptureBand {
    type Err = String;

    /// `MWIR`, or a name and its micrometres, as `flare:1.8-2.6`.
    fn from_str(text: &str) -> Result<Self, String> {
        if let Some(band) = Self::all().into_iter().find(|band| band.name == text) {
            return Ok(band);
        }
        let parts = text.split_once(':').and_then(|(name, range)| {
            let (least, greatest) = range.split_once('-')?;

            Some((name, least.parse::<f32>().ok()?, greatest.parse::<f32>().ok()?))
        });

        match parts {
            Some((name, least, greatest))
                if (1..=8).contains(&name.len()) && least >= 0.3 && greatest > least && greatest <= 100.0 =>
            {
                Ok(Self { name: name.into(), micrometers: [least, greatest] })
            }
            _ => Err(format!(
                "{text:?} is no band. Pass SWIR, MWIR or LWIR, or a name of up to 8 letters and its micrometres, as flare:1.8-2.6"
            )),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn knows_the_windows_and_takes_others() {
        assert_eq!("MWIR".parse::<CaptureBand>().unwrap().micrometers, [3.0, 5.0]);
        assert_eq!("flare:1.8-2.6".parse::<CaptureBand>().unwrap().micrometers, [1.8, 2.6]);
        for wrong in ["XWIR", "a:3-2", "too long a name:1-2", ":1-2", "a:3-3"] {
            assert!(wrong.parse::<CaptureBand>().is_err(), "{wrong}");
        }
    }
}
