//! Reads lists of numbers out of buffer views.
use super::container::{Container, list, need, whole};
use super::views::{self, View};
use crate::Error;
use std::cell::RefCell;
use std::collections::HashMap;
use std::rc::Rc;

/// A file, with the views unpacked so far: many accessors share one.
pub struct Accessors<'a> {
    pub file: Container<'a>,
    views: RefCell<HashMap<usize, Rc<View<'a>>>>,
}

#[derive(Clone, Copy)]
enum Component {
    I8,
    U8,
    I16,
    U16,
    U32,
    F32,
}

impl Component {
    fn of(code: usize) -> Result<Self, Error> {
        Ok(match code {
            5120 => Self::I8,
            5121 => Self::U8,
            5122 => Self::I16,
            5123 => Self::U16,
            5125 => Self::U32,
            5126 => Self::F32,
            _ => return Err(Error::new(format!("there is no component type {code}"))),
        })
    }

    fn bytes(self) -> usize {
        match self {
            Self::I8 | Self::U8 => 1,
            Self::I16 | Self::U16 => 2,
            Self::U32 | Self::F32 => 4,
        }
    }

    /// Double, for a whole number of 32 bits to stay itself.
    fn read(self, bytes: &[u8]) -> f64 {
        match self {
            Self::I8 => f64::from(bytes[0] as i8),
            Self::U8 => f64::from(bytes[0]),
            Self::I16 => f64::from(i16::from_le_bytes([bytes[0], bytes[1]])),
            Self::U16 => f64::from(u16::from_le_bytes([bytes[0], bytes[1]])),
            Self::U32 => f64::from(u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]])),
            Self::F32 => f64::from(f32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]])),
        }
    }

    fn normalize(self, number: f64) -> f64 {
        match self {
            Self::I8 => (number / 127.0).max(-1.0),
            Self::U8 => number / 255.0,
            Self::I16 => (number / 32_767.0).max(-1.0),
            Self::U16 => number / 65_535.0,
            Self::U32 | Self::F32 => number,
        }
    }
}

impl<'a> Accessors<'a> {
    pub fn new(file: Container<'a>) -> Self {
        Self { file, views: RefCell::default() }
    }

    /// An accessor's things, each of `N` numbers.
    pub fn read<const N: usize>(&self, index: usize) -> Result<Vec<[f64; N]>, Error> {
        let accessor = list(&self.file.json, "accessors")
            .get(index)
            .ok_or_else(|| Error::new(format!("there is no accessor {index}")))?;

        if accessor.get("sparse").is_some() {
            return Err(Error::new("does not read sparse accessors. Export the model without them"));
        }
        let component = Component::of(need(accessor, "componentType")?)?;
        let is_normalized = accessor["normalized"].as_bool().unwrap_or(false);
        let (count, size) = (need(accessor, "count")?, component.bytes());
        let view = self.view(need(accessor, "bufferView")?)?;
        let start = whole(accessor, "byteOffset").unwrap_or(0);
        let stride = view.stride.unwrap_or(size * N);

        (0..count)
            .map(|at| {
                let first = start + at * stride;
                let bytes = view
                    .bytes
                    .get(first..first + size * N)
                    .ok_or_else(|| Error::new(format!("accessor {index} ends past its buffer view")))?;

                Ok(std::array::from_fn(|item| {
                    let number = component.read(&bytes[item * size..]);

                    if is_normalized { component.normalize(number) } else { number }
                }))
            })
            .collect()
    }

    fn view(&self, index: usize) -> Result<Rc<View<'a>>, Error> {
        if let Some(view) = self.views.borrow().get(&index) {
            return Ok(view.clone());
        }
        let view = Rc::new(views::unpack(&self.file, index)?);

        self.views.borrow_mut().insert(index, view.clone());

        Ok(view)
    }
}
