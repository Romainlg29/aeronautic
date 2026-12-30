//! What a skin is made of, when it is not bare metal: layers of glass, absorber or film.
use aeronautic_airframe::Error;
use bytemuck::{Pod, Zeroable};
use glam::Vec4;
use serde::Deserialize;
use std::ops::{Add, Div, Mul, Sub};
use std::path::Path;

/// Of a vacuum, in ohms.
const IMPEDANCE_OHMS: f64 = 376.730_313;
/// Angles to a table, even in the cosine.
const ANGLES: usize = 65;
const MOST_NUMBERS: usize = 512;
/// How far a phase may turn from one frequency of a table to the next.
const TURN_RADIANS: f64 = 0.1;

/// A complex number.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Complex(pub f64, pub f64);

impl Complex {
    const ONE: Self = Self(1.0, 0.0);

    pub fn length(self) -> f64 {
        self.0.hypot(self.1)
    }

    /// The root on the side where a wave dies down as it goes.
    fn root(self) -> Self {
        let length = self.length();
        let (real, imaginary) =
            (((length + self.0) * 0.5).max(0.0).sqrt(), ((length - self.0) * 0.5).max(0.0).sqrt());

        Self(real, imaginary)
    }

    /// The cosine and the sine of a phase that may be complex.
    fn cosine_and_sine(self) -> (Self, Self) {
        let ((sine, cosine), (rise, level)) = (self.0.sin_cos(), (self.1.sinh(), self.1.cosh()));

        (Self(cosine * level, -sine * rise), Self(sine * level, cosine * rise))
    }
}

impl Add for Complex {
    type Output = Self;
    fn add(self, other: Self) -> Self {
        Self(self.0 + other.0, self.1 + other.1)
    }
}

impl Sub for Complex {
    type Output = Self;
    fn sub(self, other: Self) -> Self {
        Self(self.0 - other.0, self.1 - other.1)
    }
}

impl Mul for Complex {
    type Output = Self;
    fn mul(self, other: Self) -> Self {
        Self(self.0 * other.0 - self.1 * other.1, self.0 * other.1 + self.1 * other.0)
    }
}

impl Div for Complex {
    type Output = Self;
    fn div(self, other: Self) -> Self {
        let square = other.0 * other.0 + other.1 * other.1;

        self * Self(other.0 / square, -other.1 / square)
    }
}

/// What is behind the layers.
#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Behind {
    #[default]
    Metal,
    /// A wave comes out on the other side, as through a canopy
    Air,
}

/// A material's constants at one frequency, over a vacuum's: what stores a wave, and what
/// swallows it, both above 0.
#[derive(Clone, Copy, Debug, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Constants {
    #[serde(default)]
    pub gigahertz: f64,
    #[serde(default = "vacuum")]
    pub permittivity: [f64; 2],
    #[serde(default = "vacuum")]
    pub permeability: [f64; 2],
}

fn vacuum() -> [f64; 2] {
    [1.0, 0.0]
}

#[derive(Clone, Debug, Deserialize, PartialEq)]
#[serde(untagged, deny_unknown_fields)]
pub enum Layer {
    /// So thin that only its resistance counts, as gold on a canopy
    Film {
        #[serde(rename = "ohmsPerSquare")]
        ohms_per_square: f64,
    },
    Slab {
        millimeters: f64,
        /// By frequency. Between two they are blended, and past the ends they stay
        constants: Vec<Constants>,
    },
}

impl Layer {
    fn is_sound(&self) -> bool {
        match self {
            Self::Film { ohms_per_square } => *ohms_per_square > 0.0,
            Self::Slab { millimeters, constants } => {
                *millimeters > 0.0
                    && !constants.is_empty()
                    && constants.is_sorted_by(|a, b| a.gigahertz < b.gigahertz)
                    && constants.iter().all(|at| {
                        [at.permittivity, at.permeability]
                            .iter()
                            .all(|[stores, swallows]| *stores > 0.0 && *swallows >= 0.0)
                    })
            }
        }
    }
}

/// The skin that materials of these names stand for.
#[derive(Clone, Debug, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Skin {
    /// Of materials' names, in which `*` stands for anything
    pub material: String,
    #[serde(default)]
    pub behind: Behind,
    /// From the outside in
    pub layers: Vec<Layer>,
}

/// What comes back from a skin and what goes through it, of a field square to the plane that
/// the wave turns in, and of one along it. Bare metal sends back 1 of both.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Response {
    pub back: [Complex; 2],
    /// Over what a wave without the skin would be
    pub through: [Complex; 2],
}

impl Skin {
    /// A pane of acrylic glass or polycarbonate, without a coating.
    pub fn glass(material: &str, millimeters: f64) -> Self {
        let constants =
            vec![Constants { gigahertz: 10.0, permittivity: [2.7, 0.02], permeability: vacuum() }];

        Self {
            material: material.into(),
            behind: Behind::Air,
            layers: vec![Layer::Slab { millimeters, constants }],
        }
    }

    pub fn is_sound(&self) -> bool {
        !self.layers.is_empty() && self.layers.iter().all(Layer::is_sound)
    }

    /// Of a flat wave that comes in at an angle of this cosine, from the layers' matrices.
    pub fn respond(&self, wave_number: f64, cosine: f64) -> Response {
        // Along the surface a wave has no field to turn back
        let cosine = cosine.max(1e-4);
        let outside = [1.0 / cosine, cosine].map(|ohms| Complex(ohms, 0.0));
        let gigahertz = wave_number * 299_792_458.0 / std::f64::consts::TAU * 1e-9;
        let depth: f64 = self.layers.iter().map(Layer::meters).sum();
        let (sine, cosine_gone) = (-wave_number * depth * cosine).sin_cos();
        let mut response = Response { back: [Complex::ONE; 2], through: [Complex::default(); 2] };

        for (way, outside) in outside.into_iter().enumerate() {
            let [a, b, c, d] = self.layers.iter().fold(
                [Complex::ONE, Complex::default(), Complex::default(), Complex::ONE],
                |[a, b, c, d], layer| {
                    let [e, f, g, h] = layer.matrix(wave_number, gigahertz, cosine, way);

                    [a * e + b * g, a * f + b * h, c * e + d * g, c * f + d * h]
                },
            );
            let (field, current) = match self.behind {
                Behind::Metal => (b, d),
                Behind::Air => (a + b / outside, c + d / outside),
            };

            response.back[way] = (outside * current - field) / (outside * current + field);
            if self.behind == Behind::Air {
                response.through[way] =
                    Complex(2.0, 0.0) / (outside * current + field) * Complex(cosine_gone, sine);
            }
        }

        response
    }

    /// How well it sends waves back, from 0 to 1: to tell two sides of an aircraft apart.
    pub fn strength(&self, wave_number: f64) -> f32 {
        let part =
            |cosine| self.respond(wave_number, cosine).back.map(Complex::length).iter().sum::<f64>() * 0.5;

        ((part(1.0) + part(0.5)) * 0.5) as f32
    }

    /// How often a ray is let through where it could go either way.
    pub fn share_through(&self, wave_number: f64) -> f32 {
        if self.behind == Behind::Metal {
            return 0.0;
        }
        let Response { back, through } = self.respond(wave_number, 0.7);
        let [back, through] = [back, through].map(|both| both[0].length() + both[1].length());

        // Rays that nothing is left of would only cost time
        if through < 0.02 { 0.0 } else { (through / (back + through)).clamp(0.3, 0.9) as f32 }
    }

    /// How long a wave's way back and forth in it is, in metres of vacuum.
    fn optical_meters(&self) -> f64 {
        self.layers
            .iter()
            .map(|layer| match layer {
                Layer::Film { .. } => 0.0,
                Layer::Slab { constants, .. } => {
                    let most = constants
                        .iter()
                        .map(|at| (at.permittivity[0] * at.permeability[0]).sqrt())
                        .fold(1.0, f64::max);

                    2.0 * layer.meters() * most
                }
            })
            .sum()
    }
}

impl Layer {
    fn meters(&self) -> f64 {
        match self {
            Self::Film { .. } => 0.0,
            Self::Slab { millimeters, .. } => millimeters * 1e-3,
        }
    }

    /// From the fields behind it to those before it, with currents times a vacuum's ohms.
    fn matrix(&self, wave_number: f64, gigahertz: f64, cosine: f64, way: usize) -> [Complex; 4] {
        match self {
            Self::Film { ohms_per_square } => [
                Complex::ONE,
                Complex::default(),
                Complex(IMPEDANCE_OHMS / ohms_per_square, 0.0),
                Complex::ONE,
            ],
            Self::Slab { constants, .. } => {
                let (permittivity, permeability) = blend(constants, gigahertz);
                let straight = (permittivity * permeability - Complex(1.0 - cosine * cosine, 0.0)).root();
                let ohms = if way == 0 { permeability / straight } else { straight / permittivity };
                let phase = straight * Complex(wave_number * self.meters(), 0.0);
                // Nothing is left past this, and larger numbers would run over
                let (cosine, sine) = Complex(phase.0, phase.1.min(40.0)).cosine_and_sine();
                let turned = Complex(0.0, -1.0) * sine;

                [cosine, turned * ohms, turned / ohms, cosine]
            }
        }
    }
}

/// Of a table, in the order of its frequencies.
fn blend(constants: &[Constants], gigahertz: f64) -> (Complex, Complex) {
    let after = constants.partition_point(|at| at.gigahertz < gigahertz);
    let (low, high) = (constants[after.saturating_sub(1)], constants[after.min(constants.len() - 1)]);
    let span = high.gigahertz - low.gigahertz;
    let part = if span > 0.0 { (gigahertz - low.gigahertz) / span } else { 0.0 };
    let mix = |low: [f64; 2], high: [f64; 2]| {
        Complex(low[0], low[1]) * Complex(1.0 - part, 0.0) + Complex(high[0], high[1]) * Complex(part, 0.0)
    };

    (mix(low.permittivity, high.permittivity), mix(low.permeability, high.permeability))
}

/// Reads a file of skins: a JSON list.
pub fn read_skins(path: &Path) -> Result<Vec<Skin>, Error> {
    let wrong = |error: &dyn std::fmt::Display| Error::new(format!("{}: {error}", path.display()));
    let text = std::fs::read_to_string(path).map_err(|error| wrong(&error))?;
    let skins: Vec<Skin> = serde_json::from_str(&text).map_err(|error| wrong(&error))?;

    match skins.iter().find(|skin| !skin.is_sound()) {
        Some(skin) => Err(wrong(&format!(
            "the layers of {:?} need a thickness, constants above 0 and frequencies that rise",
            skin.material
        ))),
        None => Ok(skins),
    }
}

/// The skins' responses by frequency and angle, as `common.wgsl` reads them.
#[derive(Clone, Copy, Debug, Default, PartialEq, Pod, Zeroable)]
#[repr(C)]
pub struct Entry(Vec4);

/// The first entry says how the table is laid out. Then come all angles of each frequency
/// of each skin, in two entries: what comes back, and what goes through.
pub fn table(skins: &[Skin], least_number: f64, greatest_number: f64) -> Vec<Entry> {
    let span = greatest_number - least_number;
    let deepest = skins.iter().map(Skin::optical_meters).fold(0.0, f64::max);
    let numbers = ((span * deepest / TURN_RADIANS).ceil() as usize + 2).clamp(2, MOST_NUMBERS);
    let step = (span / (numbers - 1) as f64).max(1e-6);
    let entry = |[a, b]: [Complex; 2]| Entry(Vec4::new(a.0 as f32, a.1 as f32, b.0 as f32, b.1 as f32));
    let layout = [least_number, 1.0 / step, numbers as f64, ANGLES as f64].map(|number| number as f32);
    let rows = skins.iter().flat_map(|skin| {
        (0..numbers * ANGLES).flat_map(move |at| {
            let number = least_number + (at / ANGLES) as f64 * step;
            let Response { back, through } = skin.respond(number, (at % ANGLES) as f64 / (ANGLES - 1) as f64);

            [entry(back), entry(through)]
        })
    });

    std::iter::once(Entry(layout.into())).chain(rows).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const NUMBER: f64 = 209.58;

    fn slab(millimeters: f64, permittivity: [f64; 2]) -> Layer {
        let constants = vec![Constants { gigahertz: 10.0, permittivity, permeability: vacuum() }];

        Layer::Slab { millimeters, constants }
    }

    fn skin(behind: Behind, layers: Vec<Layer>) -> Skin {
        Skin { material: "*".into(), behind, layers }
    }

    #[test]
    fn follows_fresnel_and_loses_nothing_in_clear_glass() {
        for cosine in [1.0, 0.6, 0.2] {
            let Response { back, through } =
                skin(Behind::Air, vec![slab(7.3, [4.0, 0.0])]).respond(NUMBER, cosine);

            for way in 0..2 {
                let whole = back[way].length().powi(2) + through[way].length().powi(2);

                assert!((whole - 1.0).abs() < 1e-9, "{whole} at {cosine}");
            }
        }
        // So deep that nothing comes back from behind it: ε = 4 sends back a third
        let deep = skin(Behind::Metal, vec![slab(900.0, [4.0, 0.2])]).respond(NUMBER, 1.0);

        assert!((deep.back[0].length() - 1.0 / 3.0).abs() < 0.01, "{:?}", deep.back[0]);
        // And at Brewster's angle nothing of a field along the plane of the turn
        let brewster = skin(Behind::Metal, vec![slab(900.0, [4.0, 0.2])]).respond(NUMBER, (0.2f64).sqrt());

        assert!(brewster.back[1].length() < 0.02 && brewster.back[0].length() > 0.5, "{brewster:?}");
    }

    #[test]
    fn is_metal_when_it_is_thin_or_conducts() {
        for skin in [
            skin(Behind::Metal, vec![slab(1e-6, [3.0, 0.0])]),
            skin(Behind::Air, vec![Layer::Film { ohms_per_square: 1e-6 }]),
        ] {
            let Response { back, through } = skin.respond(NUMBER, 0.5);

            for way in 0..2 {
                assert!((back[way] - Complex::ONE).length() < 1e-4, "{back:?}");
                assert!(through[way].length() < 1e-4, "{through:?}");
            }
        }
    }

    #[test]
    fn blends_the_constants_of_two_frequencies() {
        let at =
            |gigahertz, stores| Constants { gigahertz, permittivity: [stores, 0.0], permeability: vacuum() };
        let table = [at(8.0, 2.0), at(12.0, 4.0)];

        assert_eq!([4.0, 10.0, 20.0].map(|gigahertz| blend(&table, gigahertz).0.0), [2.0, 3.0, 4.0]);
    }

    #[test]
    fn reads_the_skins_of_the_readme() {
        let text = include_str!("../../README.md");
        let start = text.find("[\n  {\n    \"material\"").expect("an example of skins");
        let end = start + text[start..].find("```").unwrap();
        let skins: Vec<Skin> = serde_json::from_str(&text[start..end]).unwrap();

        assert!(skins.len() > 1 && skins.iter().all(Skin::is_sound), "{skins:?}");
        assert_eq!(skins[0].behind, Behind::Air);
    }
}
