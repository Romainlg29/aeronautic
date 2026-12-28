use crate::views::DepthView;
use aeronautic_shape::{BODY_STATIONS, Body};

/// The body inboard of the wing's root: the round one of its largest cross-section, and
/// itself station by station.
pub(super) struct MeasuredBody {
    pub nose_meters: f64,
    pub length_meters: f64,
    pub radius_meters: f64,
    pub height_meters: f64,
    pub stations: Body,
}

/// One slice across the body.
#[derive(Clone, Copy)]
struct Slice {
    area: f64,
    height: f64,
    half_width: f64,
    bottom: f64,
    top: f64,
}

fn read_slice(top: &DepthView, column: usize, band: f64) -> Option<Slice> {
    let mut slice =
        Slice { area: 0.0, height: 0.0, half_width: 0.0, bottom: f64::INFINITY, top: f64::NEG_INFINITY };
    let mut moment = 0.0;

    for row in 0..top.height {
        let span = top.origin[1] + (row as f64 + 0.5) * top.cell_meters;
        let pixel = row * top.width + column;
        let near = f64::from(top.near[pixel]);
        let far = f64::from(top.far[pixel]);

        if span.abs() > band || near.is_nan() {
            continue;
        }

        let area = (far - near) * top.cell_meters;

        slice.area += area;
        moment += area * f64::midpoint(far, near);
        slice.half_width = slice.half_width.max(span.abs() + top.cell_meters / 2.0);
        slice.bottom = slice.bottom.min(near);
        slice.top = slice.top.max(far);
    }

    slice.height = moment / slice.area;

    (slice.area > 0.0).then_some(slice)
}

/// The slices averaged over each station's share of the length.
fn stations_of(slices: &[Option<Slice>]) -> Body {
    let mut body = Body {
        area_square_meters: [0.0; BODY_STATIONS],
        half_width_meters: [0.0; BODY_STATIONS],
        bottom_meters: [0.0; BODY_STATIONS],
        top_meters: [0.0; BODY_STATIONS],
    };
    let step = slices.len() as f64 / (BODY_STATIONS - 1) as f64;

    for station in 0..BODY_STATIONS {
        let middle = station as f64 * step;
        let last = slices.len() - 1;
        let from = ((middle - step / 2.0).max(0.0) as usize).min(last);
        let to = ((middle + step / 2.0).ceil() as usize).clamp(from + 1, slices.len());
        let seen: Vec<_> = slices[from..to].iter().flatten().collect();

        if seen.is_empty() {
            continue;
        }

        let mean = |read: fn(&Slice) -> f64| {
            (seen.iter().map(|slice| read(slice)).sum::<f64>() / seen.len() as f64) as f32
        };

        body.area_square_meters[station] = mean(|slice| slice.area);
        body.half_width_meters[station] = mean(|slice| slice.half_width);
        body.bottom_meters[station] = mean(|slice| slice.bottom);
        body.top_meters[station] = mean(|slice| slice.top);
    }

    body
}

pub(super) fn measure_body(top: &DepthView, root_span: f64) -> MeasuredBody {
    let band = root_span.max(top.cell_meters);
    let slices: Vec<_> = (0..top.width).map(|column| read_slice(top, column, band)).collect();
    let first = slices.iter().position(Option::is_some).unwrap_or(0);
    let last = slices.iter().rposition(Option::is_some).unwrap_or(0);
    let largest = slices.iter().flatten().max_by(|first, other| first.area.total_cmp(&other.area));

    MeasuredBody {
        nose_meters: -(top.origin[0] + first as f64 * top.cell_meters),
        length_meters: (last + 1 - first) as f64 * top.cell_meters,
        radius_meters: largest.map_or(0.0, |slice| (slice.area / std::f64::consts::PI).sqrt()),
        height_meters: largest.map_or(0.0, |slice| slice.height),
        stations: stations_of(&slices[first..=last]),
    }
}
