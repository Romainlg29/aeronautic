use super::columns::Column;
use super::stations::Stations;
use aeronautic_shape::{Secondary, SecondaryKind};

/// The fewest stations out from the body a canard or a tailplane has, to be one rather
/// than a stray: a few tenths of a metre on a fighter.
const LEAST_STATIONS: usize = 4;

/// A second surface with this share of the wing's area is another wing, a biplane's or a
/// tandem's, and lifts as a canard does wherever it is.
const WING_SHARE: f64 = 0.5;

/// Follows the second run along the chord out from the body, until it stops.
pub(super) fn measure_secondary(stations: &Stations, root_station: usize) -> Option<Secondary> {
    let step = stations.step_meters;
    let pairs: Vec<_> = stations.columns[root_station..]
        .iter()
        .map_while(|column| column.as_ref().and_then(|column| Some((column.wing, column.second?))))
        .collect();
    // Past a canard's tip the next one is a tailplane's
    let beside = pairs.windows(2).take_while(|pair| pair[0].1.is_beside(&pair[1].1)).count();
    let pairs = &pairs[..pairs.len().min(beside + 1)];

    if pairs.len() < LEAST_STATIONS {
        return None;
    }

    let exposed: f64 = pairs.iter().map(|(_, second)| second.chord() * step).sum();
    // Carried on through the body, as the wing's area is
    let root = pairs[0].1;
    let covered = root.chord() * root_station as f64 * step;
    // Its outermost section and the one inboard of it, for a steadier tip
    let (inner, outer) = (pairs[pairs.len() - 2].1, pairs[pairs.len() - 1].1);
    let tip_station = root_station + pairs.len() - 1;

    let wing: f64 = stations.columns[root_station..]
        .iter()
        .flatten()
        .map(|column: &Column| column.wing.chord() * step)
        .sum();
    let lifts = root.leading < pairs[0].0.leading || exposed >= WING_SHARE * wing;

    Some(Secondary {
        kind: if lifts { SecondaryKind::Canard } else { SecondaryKind::Tail },
        semispan_meters: ((tip_station as f64 + 0.5) * step) as f32,
        tip_leading_meters: f64::midpoint(outer.leading, inner.leading) as f32,
        tip_chord_meters: f64::midpoint(outer.chord(), inner.chord()).max(step) as f32,
        tip_height_meters: f64::midpoint(outer.mid, inner.mid) as f32,
        area_square_meters: ((exposed + covered) * 2.0) as f32,
    })
}
