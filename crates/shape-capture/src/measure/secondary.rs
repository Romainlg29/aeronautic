use super::columns::Run;
use super::stations::Stations;
use aeronautic_shape::{Secondary, SecondaryKind};

/// The fewest stations out from the body a canard or a tailplane has, to be one rather
/// than a stray: a few tenths of a metre on a fighter.
const LEAST_STATIONS: usize = 4;

/// Follows the second run along the chord out from the body, until it stops.
pub(super) fn measure_secondary(stations: &Stations, root_station: usize) -> Option<Secondary> {
    let step = stations.step_meters;
    let pairs: Vec<_> = stations.columns[root_station..]
        .iter()
        .map_while(|column| column.as_ref().and_then(|column| Some((column.wing, column.second?))))
        .collect();
    let is_ahead = |(wing, second): &(Run, Run)| second.leading < wing.leading;
    // Past a canard's tip the next one is a tailplane's
    let count = pairs.iter().take_while(|pair| is_ahead(pair) == is_ahead(&pairs[0])).count();
    let pairs = &pairs[..count];

    if pairs.len() < LEAST_STATIONS {
        return None;
    }

    let exposed: f64 = pairs.iter().map(|(_, second)| (second.trailing - second.leading) * step).sum();
    // Carried on through the body, as the wing's area is
    let root = pairs[0].1;
    let covered = (root.trailing - root.leading) * root_station as f64 * step;
    // Its outermost section and the one inboard of it, for a steadier tip
    let (inner, outer) = (pairs[pairs.len() - 2].1, pairs[pairs.len() - 1].1);
    let tip_station = root_station + pairs.len() - 1;

    Some(Secondary {
        kind: if is_ahead(&pairs[0]) { SecondaryKind::Canard } else { SecondaryKind::Tail },
        semispan_meters: ((tip_station as f64 + 0.5) * step) as f32,
        tip_leading_meters: f64::midpoint(outer.leading, inner.leading) as f32,
        tip_chord_meters: f64::midpoint(outer.trailing - outer.leading, inner.trailing - inner.leading)
            .max(step) as f32,
        tip_height_meters: f64::midpoint(outer.mid, inner.mid) as f32,
        area_square_meters: ((exposed + covered) * 2.0) as f32,
    })
}
