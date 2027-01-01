//! From an aircraft's triangles to what of it touches.
use crate::hull::{Hull, Limits};
use crate::pieces::{even_hull, hulls};
use crate::strikes::strikes;
use aeronautic_airframe::is_even;
use aeronautic_collision_shape as shape;
use aeronautic_collision_shape::{CollisionShape, Point, State, Wheel};
use aeronautic_flight_capture::{Change, Piece, Triangle};
use glam::{DVec3, Vec3};

/// The most points that the ground is tried against: each costs a step a few nanoseconds
/// while the aircraft is low.
const MOST_POINTS: usize = 64;
/// The most hulls of something on the aircraft.
const MOST_ADDED: usize = 8;

/// How closely an aircraft is followed.
#[derive(Clone, Copy, Debug)]
pub struct Settings {
    /// The most hulls of the clean aircraft
    pub hulls: usize,
    /// The most corners of each
    pub vertices: usize,
    /// How far of the skin may be left out of a hull
    pub tolerance_meters: f64,
}

impl Default for Settings {
    fn default() -> Self {
        Self { hulls: 16, vertices: 48, tolerance_meters: 0.02 }
    }
}

/// What may be on or open: everything of it that moves or was not there.
pub type Addition = Change;

fn corners(pieces: &[Piece]) -> Vec<DVec3> {
    pieces.iter().flat_map(|piece| &piece.triangles).flatten().copied().collect()
}

/// Whether both sides are the same. Turned to the axes that `airframe` has them in.
fn has_even_sides(triangles: &[Triangle]) -> bool {
    let turned: Vec<[Vec3; 3]> =
        triangles.iter().map(|part| part.map(|at| DVec3::new(at.z, at.y, -at.x).as_vec3())).collect();

    is_even(&turned, &vec![1.0; turned.len()])
}

/// The part that is the closest to a place.
fn part_at(pieces: &[Piece], place: DVec3) -> &str {
    pieces
        .iter()
        .flat_map(|piece| piece.triangles.iter().flatten().map(move |at| (at.distance_squared(place), piece)))
        .min_by(|one, two| one.0.total_cmp(&two.0))
        .map_or("", |(_, piece)| piece.name.as_str())
}

fn points(places: &[DVec3], pieces: &[Piece]) -> Vec<Point> {
    let point =
        |at: &DVec3| Point { at_meters: at.as_vec3().to_array(), part: part_at(pieces, *at).to_owned() };

    places.iter().map(point).collect()
}

fn write_hulls(hulls: Vec<Hull>) -> Vec<shape::Hull> {
    hulls
        .into_iter()
        .map(|hull| shape::Hull {
            vertices: hull.vertices.iter().map(|at| at.as_vec3().to_array()).collect(),
            triangles: hull.triangles.iter().map(|triangle| triangle.map(|corner| corner as u8)).collect(),
        })
        .collect()
}

/// What of an addition the ground reaches with the aircraft it is on.
fn added(addition: &Addition, clean: &[DVec3], limits: Limits) -> State {
    let own = corners(&addition.pieces);
    let all = even_hull(&[clean, &own].concat(), false, Limits { most_vertices: MOST_POINTS * 2, ..limits });
    // Those that the clean aircraft does not have
    let places: Vec<DVec3> =
        all.vertices.iter().filter(|at| !clean.contains(at) && own.contains(at)).copied().collect();
    let triangles: Vec<Triangle> =
        addition.pieces.iter().flat_map(|piece| &piece.triangles).copied().collect();
    let is_even = has_even_sides(&triangles);

    State {
        name: addition.name.clone(),
        points: points(&places, &addition.pieces),
        hulls: write_hulls(hulls(&triangles, is_even, MOST_ADDED, limits)),
    }
}

/// Works out what of an aircraft touches. `clean` is each of its parts with its gear up,
/// `gear` what the gear is called among the additions: it touches by its wheels alone.
///
/// # Errors
///
/// If there is nothing to it, or more of it than a file holds.
pub fn capture(
    clean: &[Piece],
    additions: &[Addition],
    wheels: Vec<Wheel>,
    gear: &str,
    settings: Settings,
) -> Result<CollisionShape, String> {
    if clean.iter().all(|piece| piece.triangles.is_empty()) {
        return Err("there is nothing of the aircraft left to measure".to_owned());
    }
    if !(4..=shape::MOST_VERTICES).contains(&settings.vertices) || settings.hulls == 0 {
        return Err(format!("it takes a hull at least, of 4 to {} corners", shape::MOST_VERTICES));
    }

    let triangles: Vec<Triangle> = clean.iter().flat_map(|piece| &piece.triangles).copied().collect();
    let is_even = has_even_sides(&triangles);
    let limits = Limits { tolerance_meters: settings.tolerance_meters, most_vertices: settings.vertices };
    let ground = Limits { most_vertices: MOST_POINTS, ..limits };
    let all = even_hull(&corners(clean), is_even, ground);
    let clean = State {
        name: String::new(),
        points: points(&all.vertices, clean),
        hulls: write_hulls(hulls(&triangles, is_even, settings.hulls, limits)),
    };
    let additions = additions
        .iter()
        .map(|addition| {
            let state = added(addition, &all.vertices, limits);

            if addition.name == gear { State { points: Vec::new(), ..state } } else { state }
        })
        .collect();
    let [tail, wing] = strikes(&clean.points, &wheels);
    let mut captured = CollisionShape::new(clean, additions, wheels);

    captured.tail_strike_radians = tail;
    captured.wing_strike_radians = wing;

    Ok(captured)
}
