//! From six depth views to a wing and a body, as `measureAirframe` of
//! `@aeronautic/wing-vapor` does it, for views many times as fine.
//!
//! What that one counts in pixels is metres here: a gap between a wing and its flap is
//! wider than a pixel once pixels are millimetres.

mod body;
mod columns;
mod fitting;
mod layers;
mod loading;
mod root;
mod secondary;
mod stations;
mod wing_table;

use crate::Error;
use crate::views::AirframeViews;
use aeronautic_shape::{Body, Dials, Secondary, Wing};
pub use loading::lattice_loading;

/// What the views say about an aircraft.
#[derive(Clone, Debug, PartialEq)]
pub struct Measured {
    pub dials: Dials,
    pub wing: Wing,
    pub secondary: Option<Secondary>,
    pub body: Body,
}

/// Measures the wing and the body from the six views.
pub fn measure_airframe(views: &AirframeViews) -> Result<Measured, Error> {
    let top = &views.top;
    let semispan = views.min[2].abs().max(views.max[2].abs());
    let seen = stations::read_stations(views, semispan);
    let root_station = root::find_root(&seen)?;
    let cut = wing_table::cut_pods(seen, root_station);
    let fit = wing_table::fit_trapezoid(&cut, root_station)?;
    let mut wing = wing_table::wing_table(&cut, &fit, root_station);

    wing.loading = lattice_loading(&wing);

    let root_span = root_station as f64 * cut.step_meters;
    let round = body::measure_body(top, root_span);

    Ok(Measured {
        dials: Dials {
            span_meters: (semispan * 2.0) as f32,
            root_chord_meters: (fit.trailing.at_centre - fit.leading.at_centre).max(top.cell_meters) as f32,
            tip_chord_meters: wing.chord_meters[aeronautic_shape::WING_STATIONS - 1],
            leading_edge_sweep_radians: fit.leading.slope.atan() as f32,
            apex_meters: fit.leading.at_centre as f32,
            wing_height_meters: fit.mid.at_centre as f32,
            dihedral_radians: fit.mid.slope.atan() as f32,
            thickness: fit.thickness as f32,
            root_span_meters: root_span as f32,
            nose_meters: round.nose_meters as f32,
            fuselage_length_meters: round.length_meters as f32,
            fuselage_radius_meters: round.radius_meters as f32,
            fuselage_height_meters: round.height_meters as f32,
        },
        secondary: secondary::measure_secondary(&cut, root_station),
        wing,
        body: round.stations,
    })
}
