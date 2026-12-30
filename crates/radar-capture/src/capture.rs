//! From an aircraft's states to the bytes of a `.rcs` file.
use crate::bands::CaptureBand;
use crate::facets::Surface;
use crate::finished::Finished;
use crate::layers::Skin;
use crate::looks::{Random, Sampling};
use crate::passes::Passes;
use crate::scatterer::Scatterer;
use crate::solver::{Echo, Quality, Solver};
use crate::states::{Airframe, State};
use aeronautic_airframe::{Error, Gpu, is_even, on_both_sides};
use aeronautic_radar_cross_section::{Band, Contents, Look, encode};

/// What to measure, and how finely.
#[derive(Clone, Debug, PartialEq)]
pub struct Settings {
    pub bands: Vec<CaptureBand>,
    pub sampling: Sampling,
    /// The side of a tube of rays, in the shortest wavelength
    pub ray_waves: f32,
    /// The longest side of a facet or an edge, in the shortest wavelength
    pub facet_waves: f32,
    pub bounces: u32,
    /// Measures the right side of a state that looks even too
    pub both_sides: bool,
}

impl Settings {
    fn square(&self) -> usize {
        self.sampling.side * self.sampling.side
    }

    /// The least and the greatest of all bands.
    fn wave_numbers(&self) -> [f32; 2] {
        self.bands.iter().fold([f32::INFINITY, 0.0], |[least, greatest], band| {
            [least.min(band.wave_number(0.0)), greatest.max(band.wave_number(1.0))]
        })
    }
}

/// A state's numbers, by band, square, row and column.
struct Measured {
    looks: Vec<Look>,
    /// Whether the left square stands for the right one too
    is_even: bool,
}

/// Measures every entry of every state. Calls `progress` with a state's number and the
/// entries that are done and to do in it. A state whose sides differ has twice as many, and
/// makes the file twice as large.
///
/// With `finished`, each state is kept there once measured, and one that is there already
/// is not measured again: `progress` then only hears that all of it is done.
pub fn capture(
    gpu: &Gpu,
    airframe: &Airframe,
    states: &[State],
    settings: &Settings,
    finished: Option<&Finished>,
    mut progress: impl FnMut(usize, usize, usize),
) -> Result<Vec<u8>, Error> {
    let surfaces = airframe.surfaces_of_all(states)?;
    let passes = Passes::new(gpu);
    let mut measured = Vec::new();

    for (index, surfaces) in surfaces.into_iter().enumerate() {
        let is_even = !settings.both_sides && looks_even(&surfaces, &airframe.skins, settings);
        let entries = settings.square() * if is_even { 1 } else { 2 };
        let path = finished.map(|finished| finished.path(&surfaces, &airframe.skins, settings));
        let known = path.as_ref().and_then(|path| Finished::read(path, entries * settings.bands.len()));

        if !is_even && !settings.both_sides {
            eprintln!("{}: its two sides differ, so both are measured", states[index].name);
        }
        if let Some(looks) = known {
            progress(index, entries, entries);
            measured.push(Measured { looks, is_even });
            continue;
        }
        let looks =
            measure_state(gpu, &passes, (surfaces, &airframe.skins), settings, entries, |done, all| {
                progress(index, done, all);
            })?;

        // A full disk is no reason to give up what is measured
        if let Some((finished, path)) = finished.zip(path)
            && let Err(error) = finished.write(&path, &looks)
        {
            eprintln!("this state is not kept should the capture stop: {error}");
        }
        measured.push(Measured { looks, is_even });
    }
    let is_symmetric = measured.iter().all(|state| state.is_even);
    let looks: Vec<Look> = measured
        .into_iter()
        .flat_map(
            |Measured { looks, is_even }| {
                if is_even && !is_symmetric { on_both_sides(&looks, settings.square()) } else { looks }
            },
        )
        .collect();
    let bands: Vec<Band> = settings
        .bands
        .iter()
        .map(|band| Band {
            name: &band.name,
            least_gigahertz: band.least_gigahertz,
            greatest_gigahertz: band.greatest_gigahertz,
        })
        .collect();
    let names: Vec<_> = states.iter().map(|state| state.name.as_str()).collect();

    Ok(encode(&Contents {
        side: settings.sampling.side,
        is_symmetric,
        bands: &bands,
        states: &names,
        looks: &looks,
    }))
}

fn looks_even(surfaces: &[Surface], skins: &[Skin], settings: &Settings) -> bool {
    let [least, greatest] = settings.wave_numbers();
    // The first for what has no skin
    let strengths: Vec<_> = std::iter::once(1.0)
        .chain(skins.iter().map(|skin| skin.strength(f64::from(least + greatest) * 0.5)))
        .collect();
    let (corners, reflections): (Vec<_>, Vec<_>) = surfaces
        .iter()
        .map(|surface| (surface.corners, surface.reflection * strengths[surface.skin as usize]))
        .unzip();

    is_even(&corners, &reflections)
}

/// By band, square, row and column.
fn measure_state(
    gpu: &Gpu,
    passes: &Passes,
    (surfaces, skins): (Vec<Surface>, &[Skin]),
    settings: &Settings,
    entries: usize,
    mut progress: impl FnMut(usize, usize),
) -> Result<Vec<Look>, Error> {
    let Settings { bands, sampling, .. } = settings;
    let shortest = bands.iter().map(CaptureBand::shortest_wave_meters).fold(f32::INFINITY, f32::min);
    let scatterer =
        Scatterer::new(surfaces, settings.facet_waves * shortest).with_skins(skins, settings.wave_numbers());
    let quality = Quality { ray_meters: settings.ray_waves * shortest, bounces: settings.bounces };
    let per_band = sampling.looks_per_band();
    let solver = Solver::new(gpu, passes, &scatterer, quality, per_band * bands.len())?;
    let square = settings.square();
    let mut looks = vec![Look { square_meters: 0.0, fluctuation: 0.0 }; entries * bands.len()];
    let mut random = Random::new(1);

    for entry in 0..entries {
        let mut echoes = vec![Vec::new(); bands.len()];

        for view in sampling.views(entry % square, entry >= square, bands, &mut random) {
            for (all, new) in echoes.iter_mut().zip(solver.measure(&view)?.chunks(per_band)) {
                all.extend_from_slice(new);
            }
        }
        for (band, echoes) in echoes.iter().enumerate() {
            looks[band * entries + entry] = summarize(echoes);
        }
        progress(entry + 1, entries);
    }

    Ok(looks)
}

/// The mean of what comes back with each of both polarizations, and how it varies.
fn summarize(echoes: &[Echo]) -> Look {
    let both = |read: fn(&Echo, usize) -> f32| {
        echoes.iter().flat_map(move |echo| [read(echo, 0), read(echo, 1)]).map(f64::from)
    };
    let count = echoes.len() as f64 * 2.0;
    let square_meters = both(Echo::square_meters).sum::<f64>() / count;
    // Of the powers, as they are never below 0
    let mean = both(Echo::power).sum::<f64>() / count;
    let variance = both(Echo::power).map(|power| (power - mean).powi(2)).sum::<f64>() / count;

    Look {
        square_meters: square_meters.max(0.0) as f32,
        fluctuation: if mean > 0.0 { (variance / (mean * mean)) as f32 } else { 0.0 },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn echo(horizontal: f32, vertical: f32) -> Echo {
        Echo { halves: [[[horizontal, 0.0], [0.0, vertical]]; 2] }
    }

    #[test]
    fn has_the_mean_of_both_polarizations() {
        let look = summarize(&[echo(1.0, 2.0), echo(1.0, 2.0)]);

        assert_eq!(look.square_meters, 2.5);
        assert!((look.fluctuation - 0.36).abs() < 1e-6, "{look:?}");
    }

    #[test]
    fn does_not_take_noise_for_an_echo() {
        // What the halves do not agree on cancels
        let noise = [1.0, -1.0].map(|sign| Echo { halves: [[[1.0, 0.0]; 2], [[sign, 0.0]; 2]] });

        assert_eq!(summarize(&noise).square_meters, 0.0);
    }
}
