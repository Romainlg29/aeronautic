use super::columns::Column;
use super::fitting::{POD_STATIONS, median};
use super::stations::{OUTER_FROM, Stations};
use crate::Error;
use aeronautic_shape::WING_STATIONS;

/// Sections this many times as thick for their chord as the outer wing's are body.
const BODY_THICKNESS: f64 = 2.5;

/// A leading edge that runs forward faster than this per metre inboard has left the wing
/// for the nose: 84 degrees, more swept than any wing.
const BODY_LEAP: f64 = 9.5;

/// Inboard of a nacelle the wing resumes about where its leading edge would have been,
/// no more swept than 72 degrees past it, and with about the chord it had: e^0.4.
const RESUME_LEAP: f64 = 3.0;
const RESUME_CHORD: f64 = 0.4;

/// A station that is wing, which those inboard of it are judged against.
#[derive(Clone, Copy)]
struct Outboard<'stations> {
    station: usize,
    column: &'stations Column,
}

/// The wing, and how thick its outer sections are.
struct WingLike<'stations> {
    stations: &'stations Stations,
    thickness: f64,
}

impl WingLike<'_> {
    fn is_thin(&self, column: &Column) -> bool {
        self.stations.thickness_ratio(column) <= BODY_THICKNESS * self.thickness
    }

    /// How far forward the leading edge runs for each metre inboard.
    fn leap(&self, station: usize, column: &Column, outboard: Outboard<'_>) -> f64 {
        let apart = (outboard.station - station) as f64 * self.stations.step_meters;

        (outboard.column.wing.leading - column.wing.leading) / apart
    }

    /// Whether a station breaks from the wing outboard of it. A crank bends the leading
    /// edge; only a body breaks it.
    fn is_break(&self, station: usize, column: &Column, outboard: Option<Outboard<'_>>) -> bool {
        !self.is_thin(column)
            || outboard.is_some_and(|outboard| self.leap(station, column, outboard) > BODY_LEAP)
    }

    fn is_wing_again(&self, station: usize, column: &Column, outboard: Outboard<'_>) -> bool {
        let chords = self.stations.chord(column) / self.stations.chord(outboard.column);

        self.is_thin(column)
            && self.leap(station, column, outboard).abs() <= RESUME_LEAP
            && chords.ln().abs() < RESUME_CHORD
    }

    /// Where the wing carries on inboard of a nacelle, as it never does inboard of the body.
    fn resumes_at(&self, station: usize, outboard: Option<Outboard<'_>>) -> Option<usize> {
        let outboard = outboard?;

        (station.saturating_sub(2 * POD_STATIONS)..station).rev().find(|inboard| {
            self.stations.columns[*inboard]
                .as_ref()
                .is_some_and(|column| self.is_wing_again(*inboard, column, outboard))
        })
    }
}

/// Finds the first station that is wing: in from the outer wing, until one stops looking
/// like it. Not from the tip, whose own sections are small and thick for their chord.
pub(super) fn find_root(stations: &Stations) -> Result<usize, Error> {
    let mut ratios: Vec<_> =
        stations.outer_wing()?.iter().map(|seen| stations.thickness_ratio(seen.column)).collect();
    let wing = WingLike { stations, thickness: median(&mut ratios) };
    let mut outboard = None;
    let mut last_break = None;
    let mut next = Some((OUTER_FROM * (WING_STATIONS - 1) as f64) as usize);

    while let Some(station) = next {
        match &stations.columns[station] {
            Some(column) if wing.is_break(station, column, outboard) => {
                last_break = Some(station);
                next = wing.resumes_at(station, outboard);

                if next.is_none() {
                    break;
                }
            }
            column => {
                outboard = column.as_ref().map(|column| Outboard { station, column }).or(outboard);
                next = station.checked_sub(1);
            }
        }
    }

    // A wing that resumes and then meets no body has crossed it: the middle of a blended
    // body, under its canopy or over an open bay, can look as thin as a wing
    Ok(last_break.map_or(0, |station| (station + 1).min(WING_STATIONS - 2)))
}
