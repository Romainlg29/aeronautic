//! The fins, from the side: whatever stands over the aft body.
use crate::linear::fit_line;
use crate::view::{Triangle, View};

/// A fin rises at least this far over what it stands on.
const LEAST_HEIGHT_METERS: f64 = 0.25;
/// And stands aft of this share of the length: ahead of that is a canopy.
const AFT: f64 = 0.55;
/// Down a fin its chord grows a little a row. Where it leaps, it has met the body.
const LEAP: f64 = 1.35;
/// How far down that is looked for. The first of it is the tip, which is often round.
const LEAP_METERS: f64 = 0.13;
/// Further out than this is a pair of fins, and not half of one's thickness.
const PAIR_METERS: f64 = 0.3;

/// What is this near to a fin is of it.
const BESIDE_METERS: f64 = 0.35;

/// A fin, or a pair of them.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Fins {
    /// 1 on the centre line, 2 either side of it
    pub count: u32,
    /// How far out each stands at its root, and how it leans out
    pub offset_meters: f64,
    pub cant_radians: f64,
    pub root_meters: f64,
    pub height_meters: f64,
    pub root_chord_meters: f64,
    pub tip_chord_meters: f64,
    /// How far aft its root's leading edge is
    pub leading_meters: f64,
    pub sweep_radians: f64,
}

impl Fins {
    /// The area of one, square metres.
    pub fn area(&self) -> f64 {
        self.height_meters / self.cant_radians.cos() * (self.root_chord_meters + self.tip_chord_meters) / 2.0
    }

    /// Whether a piece of the model stands where they do, and so is no wing seen from
    /// above: a fin that leans out would look like one.
    pub fn hold(&self, triangle: &Triangle) -> bool {
        let lean = self.cant_radians.tan();
        let up = triangle.map(|point| point.y - self.root_meters);
        let is_beside = triangle.iter().zip(up).all(|(point, up)| {
            let out = self.offset_meters + lean * up;
            let leading = self.leading_meters + self.sweep_radians.tan() * up;

            (point.x.abs() - out).abs() < BESIDE_METERS && point.z > leading - BESIDE_METERS
        });

        // One that starts inside the body is still a fin's if it stands well clear of it
        is_beside && (up.iter().all(|&up| up > 0.0) || up.iter().any(|&up| up > BESIDE_METERS))
    }
}

struct Row {
    height: f64,
    leading: f64,
    trailing: f64,
    out: f64,
}

/// One row of the aft body.
fn read_row(beside: &View, row: usize, from: f64) -> Option<Row> {
    let frame = &beside.frame;
    let seen: Vec<(f64, f64)> = (0..frame.columns)
        .map(|column| (frame.aft(column), row * frame.columns + column))
        .filter(|&(aft, pixel)| aft >= from && beside.is_hit(pixel))
        .map(|(aft, pixel)| (aft, beside.thickness(pixel) / 2.0))
        .collect();

    if seen.len() < 2 {
        return None;
    }

    Some(Row {
        height: frame.across(row),
        leading: seen[0].0 - frame.cell_meters / 2.0,
        trailing: seen[seen.len() - 1].0 + frame.cell_meters / 2.0,
        out: seen.iter().map(|(_, out)| out).sum::<f64>() / seen.len() as f64,
    })
}

/// Finds the fins: straight edges through their rows, carried down to the skin that they
/// stand on, whose height this far out `skin` tells.
pub fn find(beside: &View, skin: impl Fn(f64) -> f64) -> Option<Fins> {
    let frame = &beside.frame;
    let cell = frame.cell_meters;
    let from = frame.origin[0] + AFT * frame.columns as f64 * cell;
    let stride = (LEAP_METERS / cell).ceil() as usize;
    let rows: Vec<Row> = (0..frame.rows).rev().filter_map(|row| read_row(beside, row, from)).collect();
    let end = (0..rows.len())
        .find(|&index| {
            let row = &rows[index];
            let above = &rows[index.saturating_sub(stride)];
            let has_leapt = index > 2 * stride
                && row.trailing - row.leading > (above.trailing - above.leading) * LEAP + cell;

            has_leapt || (index > 0 && row.height < skin(above.out))
        })
        .unwrap_or(rows.len());
    // The tip's own rows are rounded, and those next to the body faired into it
    let fin = &rows[..end.saturating_sub(stride)];
    let fin = &fin[(fin.len() / 10).min(stride)..];

    if fin.len() < stride {
        return None;
    }

    let line =
        |of: fn(&Row) -> f64| fit_line(&fin.iter().map(|row| (row.height, of(row))).collect::<Vec<_>>());
    let at = |(start, slope): (f64, f64), height: f64| start + slope * height;
    let (leading, trailing, out) = (line(|row| row.leading), line(|row| row.trailing), line(|row| row.out));
    let tip = rows[0].height + cell / 2.0;
    let is_pair = at(out, tip) > PAIR_METERS;
    let lowest = fin[fin.len() - 1].height;
    let root = skin(if is_pair { at(out, lowest) } else { 0.0 }).min(lowest);

    if tip - root < LEAST_HEIGHT_METERS {
        return None;
    }

    Some(Fins {
        count: if is_pair { 2 } else { 1 },
        offset_meters: if is_pair { at(out, root).max(0.0) } else { 0.0 },
        cant_radians: if is_pair { out.1.atan() } else { 0.0 },
        root_meters: root,
        height_meters: tip - root,
        root_chord_meters: (at(trailing, root) - at(leading, root)).max(cell),
        tip_chord_meters: (at(trailing, tip) - at(leading, tip)).max(cell),
        leading_meters: at(leading, root),
        sweep_radians: leading.1.atan().max(0.0),
    })
}
