use super::columns::Column;
use super::fitting::{Line, median, smooth_table, without_pods};
use super::stations::{Seen, Stations};
use crate::Error;
use aeronautic_shape::{WING_STATIONS, Wing};

/// The thickest a section is taken to be for its chord, against the wing's median: the
/// root of a fin read as section is far thicker.
const ROOT_THICKNESS: f64 = 1.5;

/// The straight wing that fits, its lines read at the centreline.
pub(super) struct TrapezoidFit {
    pub leading: Line,
    pub trailing: Line,
    pub mid: Line,
    pub thickness: f64,
}

/// Cuts nacelles and pods off the edges they jut from.
pub(super) fn cut_pods(mut stations: Stations, root_station: usize) -> Stations {
    let edge = |read: fn(&Column) -> f64, outward| {
        let seen: Vec<_> = stations.columns.iter().map(|column| column.as_ref().map(read)).collect();

        without_pods(&seen, root_station, outward)
    };
    let leading = edge(|column| column.wing.leading, -1.0);
    let trailing = edge(|column| column.wing.trailing, 1.0);

    for (station, column) in stations.columns.iter_mut().enumerate() {
        if let (Some(column), Some(leading), Some(trailing)) = (column, leading[station], trailing[station]) {
            column.wing.leading = leading;
            column.wing.trailing = trailing;
        }
    }

    stations
}

fn fit_line(seen: &[Seen<'_>], read: fn(&Column) -> f64) -> Line {
    Line::fit(seen.iter().map(|seen| (seen.span_meters, read(seen.column), 1.0)))
}

/// Fits straight lines to the wing. The edges over the outer wing alone: a crank or a
/// strake inboard is the table's to keep.
pub(super) fn fit_trapezoid(stations: &Stations, root_station: usize) -> Result<TrapezoidFit, Error> {
    let outer = stations.outer_wing()?;
    let wing = stations.seen_from(root_station as f64);
    let mut ratios: Vec<_> = wing.iter().map(|seen| stations.thickness_ratio(seen.column)).collect();

    Ok(TrapezoidFit {
        leading: fit_line(&outer, |column| column.wing.leading),
        trailing: fit_line(&outer, |column| column.wing.trailing),
        mid: fit_line(&wing, |column| column.wing.mid),
        thickness: median(&mut ratios),
    })
}

/// The wing as a table: what was seen outboard of the root, and the straight wing through
/// the body. Its loading is still to be worked out.
pub(super) fn wing_table(stations: &Stations, fit: &TrapezoidFit, root_station: usize) -> Wing {
    let mut wing = Wing {
        semispan_meters: stations.semispan_meters as f32,
        leading_meters: [0.0; WING_STATIONS],
        chord_meters: [0.0; WING_STATIONS],
        mid_meters: [0.0; WING_STATIONS],
        thickness: [0.0; WING_STATIONS],
        loading: [0.0; WING_STATIONS],
    };

    for (station, column) in stations.columns.iter().enumerate() {
        let span = station as f64 * stations.step_meters;
        let seen = column.as_ref().filter(|_| station >= root_station);
        let (leading, trailing, mid) = seen.map_or_else(
            || (fit.leading.at(span), fit.trailing.at(span), fit.mid.at(span)),
            |column| (column.wing.leading, column.wing.trailing, column.wing.mid),
        );
        let chord = (trailing - leading).max(stations.cell_meters);

        wing.leading_meters[station] = leading as f32;
        wing.chord_meters[station] = chord as f32;
        wing.mid_meters[station] = mid as f32;
        wing.thickness[station] = seen
            .map_or(fit.thickness, |column| (column.thickness / chord).min(ROOT_THICKNESS * fit.thickness))
            as f32;
    }

    smooth_table(&mut wing, root_station);

    wing
}
