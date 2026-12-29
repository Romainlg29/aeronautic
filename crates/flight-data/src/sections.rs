//! What a file holds after its additions, since version 3: sections that each say what
//! they are and how long, so that a reader skips those that it does not know.
use crate::file::{Bytes, ReadError};
use alloc::vec::Vec;

/// What a section is known by.
pub(crate) type Tag = [u8; 4];

/// Each section up to the end of a file: its tag and what it holds.
pub(crate) fn sections(mut bytes: Bytes<'_>) -> impl Iterator<Item = Result<(Tag, &[u8]), ReadError>> {
    core::iter::from_fn(move || {
        if bytes.is_empty() {
            return None;
        }

        let read = read_section(&mut bytes);

        // Past one that is damaged there is nothing to find
        if read.is_err() {
            bytes = Bytes::new(&[]);
        }

        Some(read)
    })
}

fn read_section<'a>(bytes: &mut Bytes<'a>) -> Result<(Tag, &'a [u8]), ReadError> {
    let tag = bytes.take()?;
    let length = u32::from_le_bytes(bytes.take()?);

    Ok((tag, bytes.slice(length as usize)?))
}

/// Writes one at the end of a file.
#[cfg_attr(not(test), expect(dead_code, reason = "no section is written yet"))]
pub(crate) fn write_section(file: &mut Vec<u8>, tag: Tag, data: &[u8]) {
    file.extend(tag);
    file.extend((data.len() as u32).to_le_bytes());
    file.extend(data);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_back_each_that_it_wrote() {
        let mut file = Vec::new();

        write_section(&mut file, *b"ONE ", &[1, 2, 3]);
        write_section(&mut file, *b"NONE", &[]);

        let read: Result<Vec<_>, _> = sections(Bytes::new(&file)).collect();

        assert_eq!(read, Ok(alloc::vec![(*b"ONE ", &[1, 2, 3][..]), (*b"NONE", &[][..])]));
    }

    #[test]
    fn refuses_one_that_runs_past_the_end() {
        let mut file = Vec::new();

        write_section(&mut file, *b"LONG", &[1, 2, 3]);
        file.pop();

        assert_eq!(sections(Bytes::new(&file)).last(), Some(Err(ReadError::Damaged)));
    }
}
