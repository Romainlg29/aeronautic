use crate::{CollisionShape, Hull, MAGIC, Point, STEPS, State, VERSION, Wheel};
use alloc::string::String;
use alloc::vec::Vec;
use core::fmt;

#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum ReadError {
    /// It does not start as one
    NotCollisionShape,
    /// Written by another version of the capture: capture the model again
    OtherVersion(u32),
    /// It ends too early, or holds what no capture writes
    Damaged,
}

impl fmt::Display for ReadError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::NotCollisionShape => formatter.write_str("not a file of collision-capture"),
            Self::OtherVersion(version) => {
                write!(formatter, "version {version}, and this reads {VERSION}: capture the model again")
            }
            Self::Damaged => formatter.write_str("damaged: capture the model again, or fetch it again"),
        }
    }
}

impl core::error::Error for ReadError {}

/// Takes a file apart from its start.
struct Bytes<'a>(&'a [u8]);

impl<'a> Bytes<'a> {
    fn take<const COUNT: usize>(&mut self) -> Result<[u8; COUNT], ReadError> {
        let (taken, left) = self.0.split_first_chunk().ok_or(ReadError::Damaged)?;

        self.0 = left;

        Ok(*taken)
    }

    fn count(&mut self) -> Result<usize, ReadError> {
        Ok(usize::from(u16::from_le_bytes(self.take()?)))
    }

    fn number(&mut self) -> Result<f32, ReadError> {
        let number = f32::from_le_bytes(self.take()?);

        if number.is_finite() { Ok(number) } else { Err(ReadError::Damaged) }
    }

    fn place(&mut self) -> Result<[f32; 3], ReadError> {
        Ok([self.number()?, self.number()?, self.number()?])
    }

    /// Something that comes several times, after how many times it does.
    fn list<T>(&mut self, read: impl Fn(&mut Self) -> Result<T, ReadError>) -> Result<Vec<T>, ReadError> {
        let count = self.count()?;

        (0..count).map(|_| read(self)).collect()
    }

    fn name(&mut self) -> Result<String, ReadError> {
        let length = self.count()?;
        let (name, left) = self.0.split_at_checked(length).ok_or(ReadError::Damaged)?;

        self.0 = left;

        core::str::from_utf8(name).map(Into::into).map_err(|_| ReadError::Damaged)
    }

    fn wheel(&mut self) -> Result<Wheel, ReadError> {
        Ok(Wheel {
            at_meters: self.place()?,
            radius_meters: self.number()?,
            width_meters: self.number()?,
            tires: u16::from_le_bytes(self.take()?),
        })
    }

    fn point(&mut self, parts: &[String]) -> Result<Point, ReadError> {
        let at_meters = self.place()?;
        let part = parts.get(self.count()?).ok_or(ReadError::Damaged)?.clone();

        Ok(Point { at_meters, part })
    }

    fn hull(&mut self) -> Result<Hull, ReadError> {
        let least = self.place()?;
        let steps = self.place()?.map(|size| size / STEPS);
        let vertices = self.list(|bytes| {
            let mut vertex = least;

            for axis in 0..3 {
                vertex[axis] += f32::from(u16::from_le_bytes(bytes.take()?)) * steps[axis];
            }

            Ok(vertex)
        })?;
        let triangles = self.list(|bytes| bytes.take::<3>())?;

        if triangles.iter().flatten().any(|corner| usize::from(*corner) >= vertices.len()) {
            return Err(ReadError::Damaged);
        }

        Ok(Hull { vertices, triangles })
    }
}

/// An angle, which is 0 for none.
fn angle(radians: f32) -> Option<f32> {
    (radians > 0.0).then_some(radians)
}

impl CollisionShape {
    /// Reads a file.
    pub fn from_bytes(bytes: &[u8]) -> Result<Self, ReadError> {
        let mut bytes = Bytes(bytes);

        if bytes.take() != Ok(MAGIC) {
            return Err(ReadError::NotCollisionShape);
        }

        let version = u32::from_le_bytes(bytes.take()?);

        if version != VERSION {
            return Err(ReadError::OtherVersion(version));
        }

        let tail_strike_radians = angle(bytes.number()?);
        let wing_strike_radians = angle(bytes.number()?);
        let parts = bytes.list(Bytes::name)?;
        let wheels = bytes.list(Bytes::wheel)?;
        let states = bytes.list(|bytes| {
            Ok(State {
                name: bytes.name()?,
                points: bytes.list(|bytes| bytes.point(&parts))?,
                hulls: bytes.list(Bytes::hull)?,
            })
        })?;

        if states.is_empty() || !bytes.0.is_empty() {
            return Err(ReadError::Damaged);
        }

        Ok(Self { tail_strike_radians, wing_strike_radians, wheels, states })
    }
}
