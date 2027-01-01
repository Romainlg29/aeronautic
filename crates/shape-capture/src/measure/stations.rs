use super::columns::{Column, Run, average_columns, median_column, read_column};
use crate::Error;
use crate::views::AirframeViews;
use aeronautic_shape::WING_STATIONS;

/// The outer wing the straight fits are made over, as shares of the semispan: clear of
/// the body, and of whatever the tip carries.
pub(super) const OUTER_FROM: f64 = 0.5;
const OUTER_TO: f64 = 0.92;

/// What is over or under the wing is a surface if it reaches this share of the semispan
/// along it, and otherwise a flap's track or the lip of an intake.
const LEAST_SPAN: f64 = 0.2;

/// Rows read for each station, over the middle of its share of the span.
const ROWS: i32 = 5;
const ROWS_REACH: f64 = 0.25;

/// The aircraft, column by column across its span.
pub(super) struct Stations {
    pub columns: Vec<Option<Column>>,
    pub semispan_meters: f64,
    /// From one station to the next
    pub step_meters: f64,
    pub cell_meters: f64,
}

/// A station that was seen, and how far out it is.
#[derive(Clone, Copy)]
pub(super) struct Seen<'stations> {
    pub column: &'stations Column,
    pub span_meters: f64,
}

/// Reads every station. Both wings are averaged: a model is rarely quite symmetric.
pub(super) fn read_stations(views: &AirframeViews, semispan_meters: f64) -> Stations {
    let step_meters = semispan_meters / (WING_STATIONS - 1) as f64;
    let top = &views.top;
    let longest = (0..3).map(|axis| views.max[axis] - views.min[axis]).fold(0.0, f64::max);
    let side_column = |span: f64, side: f64, is_flat: bool| {
        let rows: Vec<_> = (0..ROWS)
            .filter_map(|row| {
                let apart = f64::from(row * 2 - (ROWS - 1)) / f64::from(ROWS - 1);
                // Half a pixel in from the tip, whose own row would read empty
                let out = (span + apart * ROWS_REACH * step_meters)
                    .clamp(0.0, semispan_meters - top.cell_meters / 2.0);

                read_column(top, out * side, longest, is_flat)
            })
            .collect();

        median_column(&rows)
    };

    let read = |station: usize, is_flat: bool| {
        let span = station as f64 * step_meters;

        average_columns(side_column(span, 1.0, is_flat), side_column(span, -1.0, is_flat))
    };
    let columns: Vec<_> = (0..WING_STATIONS).map(|station| read(station, false)).collect();
    let is_stray = |station: usize| {
        let inboard = goes_on(columns[..=station].iter().rev());
        let outboard = goes_on(columns[station..].iter());

        ((inboard + outboard + 1) as f64) < LEAST_SPAN * WING_STATIONS as f64
    };

    Stations {
        columns: columns
            .iter()
            .enumerate()
            .map(|(station, column)| {
                let is_layered = column.is_some_and(|column| column.is_layered);

                if is_layered && is_stray(station) { read(station, true) } else { *column }
            })
            .collect(),
        semispan_meters,
        step_meters,
        cell_meters: top.cell_meters,
    }
}

/// How many stations on the first one's second surface goes.
fn goes_on<'columns>(columns: impl Iterator<Item = &'columns Option<Column>>) -> usize {
    let seconds: Vec<Run> = columns.map_while(|column| column.and_then(|column| column.second)).collect();

    seconds.windows(2).take_while(|pair| pair[0].is_beside(&pair[1])).count()
}

impl Stations {
    /// The stations seen from one of them to the outer wing's end.
    pub(super) fn seen_from(&self, from: f64) -> Vec<Seen<'_>> {
        let to = OUTER_TO * (WING_STATIONS - 1) as f64;

        self.columns
            .iter()
            .enumerate()
            .filter(|(station, _)| *station as f64 >= from && *station as f64 <= to)
            .filter_map(|(station, column)| {
                column.as_ref().map(|column| Seen { column, span_meters: station as f64 * self.step_meters })
            })
            .collect()
    }

    /// The outer wing, which is certainly wing: the rest is judged against it.
    pub(super) fn outer_wing(&self) -> Result<Vec<Seen<'_>>, Error> {
        let outer = self.seen_from(OUTER_FROM * (WING_STATIONS - 1) as f64);

        if outer.len() < 2 { Err(Error::NoWing) } else { Ok(outer) }
    }

    /// A column's chord, never under a pixel.
    pub(super) fn chord(&self, column: &Column) -> f64 {
        (column.wing.trailing - column.wing.leading).max(self.cell_meters)
    }

    pub(super) fn thickness_ratio(&self, column: &Column) -> f64 {
        column.thickness / self.chord(column)
    }
}
