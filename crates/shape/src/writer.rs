use crate::format::{MAGIC, VERSION, words};
use crate::{BODY_STATIONS, SecondaryKind, Shape, WING_STATIONS};
use alloc::vec::Vec;

impl Shape {
    /// The file.
    pub fn to_bytes(&self) -> Vec<u8> {
        let length = words(self.engines.len()) * 4;
        let mut bytes = Vec::with_capacity(length);

        bytes.extend(MAGIC);

        for count in [
            VERSION,
            length as u32,
            self.source,
            WING_STATIONS as u32,
            BODY_STATIONS as u32,
            self.engines.len() as u32,
            match self.secondary.map(|secondary| secondary.kind) {
                None => 0,
                Some(SecondaryKind::Canard) => 1,
                Some(SecondaryKind::Tail) => 2,
            },
        ] {
            bytes.extend(count.to_le_bytes());
        }

        let mut write = |values: &[f32]| {
            for value in values {
                bytes.extend(value.to_le_bytes());
            }
        };

        write(&self.frame.position);
        write(&self.frame.forward);
        write(&self.frame.up);
        write(&self.min);
        write(&self.max);
        write(&self.dials.to_array());
        write(&self.secondary.map_or([0.0; 5], |secondary| {
            [
                secondary.semispan_meters,
                secondary.tip_leading_meters,
                secondary.tip_chord_meters,
                secondary.tip_height_meters,
                secondary.area_square_meters,
            ]
        }));
        write(&[self.wing.semispan_meters, self.cell_meters, 0.0]);
        write(&self.wing.leading_meters);
        write(&self.wing.chord_meters);
        write(&self.wing.mid_meters);
        write(&self.wing.thickness);
        write(&self.wing.loading);
        write(&self.body.area_square_meters);
        write(&self.body.half_width_meters);
        write(&self.body.bottom_meters);
        write(&self.body.top_meters);
        self.engines.iter().for_each(|engine| write(engine));

        bytes
    }
}
