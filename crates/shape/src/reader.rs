use crate::format::{MAGIC, VERSION, words};
use crate::{
    BODY_STATIONS, Body, Dials, Frame, ReadError, Secondary, SecondaryKind, Shape, WING_STATIONS, Wing,
};

/// The file's words, one after the other, and zeros past its end.
struct Words<'bytes> {
    words: core::slice::Iter<'bytes, [u8; 4]>,
}

impl Words<'_> {
    fn count(&mut self) -> u32 {
        self.words.next().map_or(0, |word| u32::from_le_bytes(*word))
    }

    fn float(&mut self) -> f32 {
        f32::from_bits(self.count())
    }

    fn floats<const COUNT: usize>(&mut self) -> [f32; COUNT] {
        core::array::from_fn(|_| self.float())
    }
}

impl Dials {
    pub(crate) fn to_array(self) -> [f32; 13] {
        [
            self.span_meters,
            self.root_chord_meters,
            self.tip_chord_meters,
            self.leading_edge_sweep_radians,
            self.apex_meters,
            self.wing_height_meters,
            self.dihedral_radians,
            self.thickness,
            self.root_span_meters,
            self.nose_meters,
            self.fuselage_length_meters,
            self.fuselage_radius_meters,
            self.fuselage_height_meters,
        ]
    }

    /// Fields are read in the order they are written here, which is the file's.
    fn read(words: &mut Words<'_>) -> Self {
        Self {
            span_meters: words.float(),
            root_chord_meters: words.float(),
            tip_chord_meters: words.float(),
            leading_edge_sweep_radians: words.float(),
            apex_meters: words.float(),
            wing_height_meters: words.float(),
            dihedral_radians: words.float(),
            thickness: words.float(),
            root_span_meters: words.float(),
            nose_meters: words.float(),
            fuselage_length_meters: words.float(),
            fuselage_radius_meters: words.float(),
            fuselage_height_meters: words.float(),
        }
    }
}

fn read_secondary(kind: u32, words: &mut Words<'_>) -> Result<Option<Secondary>, ReadError> {
    let [semispan, leading, chord, height, area] = words.floats();
    let kind = match kind {
        0 => return Ok(None),
        1 => SecondaryKind::Canard,
        2 => SecondaryKind::Tail,
        _ => return Err(ReadError::Damaged),
    };

    Ok(Some(Secondary {
        kind,
        semispan_meters: semispan,
        tip_leading_meters: leading,
        tip_chord_meters: chord,
        tip_height_meters: height,
        area_square_meters: area,
    }))
}

impl Shape {
    /// Reads a file that `to_bytes` made.
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, ReadError> {
        if !bytes.starts_with(&MAGIC) {
            return Err(ReadError::NotAShape);
        }

        let mut file = Words { words: bytes[MAGIC.len()..].as_chunks().0.iter() };
        let version = file.count();

        if version != VERSION {
            return Err(ReadError::OtherVersion(version));
        }

        let [length, source, wing_stations, body_stations, engines, secondary] =
            core::array::from_fn(|_| file.count());

        if wing_stations as usize != WING_STATIONS
            || body_stations as usize != BODY_STATIONS
            || length as usize != bytes.len()
            || engines as usize > bytes.len()
            || words(engines as usize) * 4 != bytes.len()
        {
            return Err(ReadError::Damaged);
        }

        let frame = Frame { position: file.floats(), forward: file.floats(), up: file.floats() };
        let min = file.floats();
        let max = file.floats();
        let dials = Dials::read(&mut file);
        let secondary = read_secondary(secondary, &mut file)?;
        let [semispan_meters, cell_meters, _spare] = file.floats();

        Ok(Self {
            frame,
            min,
            max,
            cell_meters,
            source,
            dials,
            wing: Wing {
                semispan_meters,
                leading_meters: file.floats(),
                chord_meters: file.floats(),
                mid_meters: file.floats(),
                thickness: file.floats(),
                loading: file.floats(),
            },
            secondary,
            body: Body {
                area_square_meters: file.floats(),
                half_width_meters: file.floats(),
                bottom_meters: file.floats(),
                top_meters: file.floats(),
            },
            engines: (0..engines).map(|_| file.floats()).collect(),
        })
    }
}
