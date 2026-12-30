//! What is behind one pixel of a view, one thing after another: a wing and the tail under
//! it, or a fin and the one beyond.
use crate::view::{Frame, Triangle, View};
use glam::DVec3;

/// Hits nearer to each other than this are one skin, metres.
const SAME_METERS: f64 = 1e-4;
/// Closer together than this share of the length, two skins are of one thing, even where a
/// model leaves its end open.
const LEAST_GAP: f64 = 0.015;

/// Every skin behind each pixel, nearest first.
pub struct Layers {
    pub frame: Frame,
    /// Where each pixel's hits start, and the last ones' end
    starts: Vec<u32>,
    depths: Vec<f64>,
}

impl Layers {
    pub fn draw(frame: Frame, triangles: &[Triangle]) -> Self {
        let mut hits: Vec<(u32, f64)> = Vec::new();

        for triangle in triangles {
            frame.cover(triangle.map(|corner| frame.lay(corner)), |pixel, depth| {
                hits.push((pixel as u32, depth));
            });
        }

        hits.sort_unstable_by(|one, two| one.0.cmp(&two.0).then(one.1.total_cmp(&two.1)));
        hits.dedup_by(|next, last| next.0 == last.0 && next.1 - last.1 < SAME_METERS);

        let mut starts = vec![0; frame.columns * frame.rows + 1];

        for (pixel, _) in &hits {
            starts[*pixel as usize + 1] += 1;
        }
        for pixel in 1..starts.len() {
            starts[pixel] += starts[pixel - 1];
        }

        Self { frame, starts, depths: hits.into_iter().map(|hit| hit.1).collect() }
    }

    /// What is solid behind a pixel, each from its nearer to its further skin. `is_open`
    /// says whether a depth between two skins is out in the air.
    pub fn solids(&self, pixel: usize, is_open: impl Fn(f64) -> bool) -> Vec<[f64; 2]> {
        let hits = &self.depths[self.starts[pixel] as usize..self.starts[pixel + 1] as usize];
        let gap = LEAST_GAP * self.frame.columns as f64 * self.frame.cell_meters;
        let mut solids: Vec<[f64; 2]> = Vec::new();

        for &depth in hits {
            match solids.last_mut() {
                Some([_, far]) if depth - *far < gap || !is_open((*far + depth) / 2.0) => *far = depth,
                _ => solids.push([depth, depth]),
            }
        }

        solids
    }
}

/// The air under one thing and over another, behind the pixels of a view from above: a pixel
/// each, from its nearer to its further end. In their order.
pub fn air_between(layers: &Layers, beside: &View) -> Vec<(usize, [f64; 2])> {
    let frame = layers.frame;

    (0..frame.columns * frame.rows)
        .flat_map(|pixel| {
            let (out, aft) = (frame.across(pixel / frame.columns), frame.aft(pixel % frame.columns));
            // Only what is open to a side: ahead, an intake would be too
            let solids = layers.solids(pixel, |height| is_clear(beside, aft, height, out));

            solids.windows(2).map(|pair| (pixel, [pair[0][1], pair[1][0]])).collect::<Vec<_>>()
        })
        .collect()
}

/// The aircraft from above, from beside and from ahead, to tell what is out in the air.
pub struct Outside<'a> {
    pub above: &'a View,
    pub beside: &'a View,
    pub ahead: &'a View,
}

impl Outside<'_> {
    /// Whether nothing is between a place and the open air over or under it.
    pub fn is_open_upright(&self, place: DVec3) -> bool {
        is_clear(self.above, place.z, place.x, place.y)
    }

    pub fn is_open_beside(&self, place: DVec3) -> bool {
        is_clear(self.beside, place.z, place.y, place.x)
    }

    /// Or ahead or behind it, or to a side.
    pub fn is_open_level(&self, place: DVec3) -> bool {
        self.is_open_beside(place) || is_clear(self.ahead, place.y, place.x, place.z)
    }
}

fn is_clear(view: &View, along: f64, across: f64, depth: f64) -> bool {
    view.frame.pixel(along, across).is_none_or(|pixel| depth < view.near[pixel] || depth > view.far[pixel])
}
