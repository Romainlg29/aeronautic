use crate::{BODY_STATIONS, WING_STATIONS};

/// The file's first four bytes.
pub const MAGIC: [u8; 4] = *b"ASHP";

/// Raised whenever the layout changes: an old file is refused rather than misread.
pub const VERSION: u32 = 1;

/// Words of four bytes before the tables: eight counts, then 36 floats.
pub(crate) const HEADER_WORDS: usize = 44;

/// The words of a file with this many engines.
pub(crate) const fn words(engines: usize) -> usize {
    HEADER_WORDS + 5 * WING_STATIONS + 4 * BODY_STATIONS + 3 * engines
}
