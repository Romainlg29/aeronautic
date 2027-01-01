//! The states that a capture has finished, on disk until its file is written.
use crate::capture::Settings;
use crate::facets::Surface;
use crate::layers::Skin;
use aeronautic_airframe::Error;
use aeronautic_radar_cross_section::Look;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

const EXTENSION: &str = "looks";
const LOOK_BYTES: usize = 8;

/// A folder of them. Each is named by all that its numbers follow from, so what was
/// measured of another shape, or in another way, is never taken for it.
pub struct Finished {
    folder: PathBuf,
    /// Of the program that measures
    tool: u64,
}

impl Finished {
    /// `tool` is any bytes that change with the program, as the program's own. The folder
    /// is made when the first state is finished.
    pub fn new(folder: impl Into<PathBuf>, tool: &[u8]) -> Self {
        Self { folder: folder.into(), tool: hash(FIRST_HASH, tool) }
    }

    /// The file of a state. Its name plays no part, so a state can be renamed.
    pub(crate) fn path(&self, surfaces: &[Surface], skins: &[Skin], settings: &Settings) -> PathBuf {
        let settings = format!("{settings:?}{skins:?}");
        let state = surfaces.iter().fold(hash(self.tool, settings.as_bytes()), |state, surface| {
            let corners = surface.corners.iter().flat_map(|corner| corner.to_array());

            corners
                .chain([surface.reflection, surface.skin as f32])
                .fold(state, |state, number| hash(state, &number.to_le_bytes()))
        });

        self.folder.join(format!("{state:016x}.{EXTENSION}"))
    }

    /// None when there are not `count` looks, as before the state is measured.
    pub(crate) fn read(path: &Path, count: usize) -> Option<Vec<Look>> {
        let bytes = fs::read(path).ok()?;
        let looks = bytes.as_chunks::<LOOK_BYTES>().0.iter().map(|&[a, b, c, d, e, f, g, h]| Look {
            square_meters: f32::from_le_bytes([a, b, c, d]),
            fluctuation: f32::from_le_bytes([e, f, g, h]),
        });

        (bytes.len() == count * LOOK_BYTES).then(|| looks.collect())
    }

    pub(crate) fn write(&self, path: &Path, looks: &[Look]) -> Result<(), Error> {
        let bytes: Vec<u8> = looks
            .iter()
            .flat_map(|look| [look.square_meters, look.fluctuation])
            .flat_map(f32::to_le_bytes)
            .collect();
        // Renamed once whole, so that a crash leaves no half of a state
        let part = path.with_extension("part");
        let written = fs::create_dir_all(&self.folder).and_then(|()| {
            let mut file = fs::File::create(&part)?;

            file.write_all(&bytes)?;
            file.sync_all()?;
            fs::rename(&part, path)
        });

        written.map_err(|error| wrong(path, &error))
    }

    /// Removes the states, those of earlier runs too, and the folder if nothing else is in it.
    pub fn remove(self) -> Result<(), Error> {
        let named = |error| wrong(&self.folder, &error);

        if !self.folder.exists() {
            return Ok(());
        }

        for entry in fs::read_dir(&self.folder).map_err(named)? {
            let path = entry.map_err(named)?.path();

            if path.extension().is_some_and(|extension| extension == EXTENSION || extension == "part") {
                fs::remove_file(&path).map_err(named)?;
            }
        }
        // It stays when something else is in it
        let _ = fs::remove_dir(&self.folder);

        Ok(())
    }
}

fn wrong(path: &Path, error: &std::io::Error) -> Error {
    Error::new(format!("{}: {error}", path.display()))
}

const FIRST_HASH: u64 = 0xcbf2_9ce4_8422_2325;

/// FNV-1a: the standard library's hash may change from one Rust to the next.
fn hash(from: u64, bytes: &[u8]) -> u64 {
    bytes.iter().fold(from, |hash, byte| (hash ^ u64::from(*byte)).wrapping_mul(0x0000_0100_0000_01b3))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::looks::Sampling;
    use glam::Vec3;

    fn settings() -> Settings {
        Settings {
            bands: vec!["X".parse().unwrap()],
            sampling: Sampling { side: 3, views_across: 1, looks_across: 8 },
            ray_waves: 0.4,
            facet_waves: 4.0,
            bounces: 6,
            both_sides: false,
        }
    }

    #[test]
    fn tells_apart_what_measures_differently() {
        let folder = std::env::temp_dir().join(format!("radar-capture-names-{}", std::process::id()));
        let metal = Surface::metal([Vec3::ZERO, Vec3::X, Vec3::Y]);
        let path = |tool: &[u8], reflection, bounces| {
            let surface = Surface { reflection, ..metal };

            Finished::new(&folder, tool).path(&[surface], &[], &Settings { bounces, ..settings() })
        };
        let first = path(b"tool", 1.0, 6);

        assert_eq!(first, path(b"tool", 1.0, 6));
        for other in [path(b"newer", 1.0, 6), path(b"tool", 0.1, 6), path(b"tool", 1.0, 7)] {
            assert_ne!(first, other);
        }
    }

    #[test]
    fn gives_back_what_it_was_given_and_nothing_cut_short() {
        let folder = std::env::temp_dir().join(format!("radar-capture-looks-{}", std::process::id()));
        let finished = Finished::new(&folder, b"tool");
        let path = finished.path(&[], &[], &settings());
        let looks =
            [Look { square_meters: 0.1, fluctuation: 1.5 }, Look { square_meters: 3.0, fluctuation: 0.0 }];

        assert!(Finished::read(&path, 2).is_none());
        finished.write(&path, &looks).unwrap();
        assert_eq!(Finished::read(&path, 2).unwrap(), looks);
        fs::write(&path, &fs::read(&path).unwrap()[..12]).unwrap();
        assert!(Finished::read(&path, 2).is_none());

        finished.remove().unwrap();
        assert!(!folder.exists());
    }
}
