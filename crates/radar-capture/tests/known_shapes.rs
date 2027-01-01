//! Shapes whose cross-section is known in closed form, or measured to be.
use aeronautic_airframe::Gpu;
use aeronautic_radar_capture::facets::Surface;
use aeronautic_radar_capture::layers::{Behind, Constants, Layer, Skin};
use aeronautic_radar_capture::looks::View;
use aeronautic_radar_capture::passes::Passes;
use aeronautic_radar_capture::scatterer::Scatterer;
use aeronautic_radar_capture::solver::{Echo, Quality, Solver};
use glam::Vec3;
use std::f32::consts::{PI, TAU};

const WAVE_METERS: f32 = 0.03;
const WAVE_NUMBER: f32 = TAU / WAVE_METERS;

/// Echoes from each of the directions, of a wave of 3 cm.
fn echoes(surfaces: Vec<Surface>, directions: &[Vec3], bounces: u32) -> Vec<Echo> {
    echoes_with(surfaces, &[], directions, bounces)
}

fn echoes_with(surfaces: Vec<Surface>, skins: &[Skin], directions: &[Vec3], bounces: u32) -> Vec<Echo> {
    let gpu = Gpu::open().expect("a GPU, or mesa-vulkan-drivers");
    let passes = Passes::new(&gpu);
    let scatterer = Scatterer::new(surfaces, WAVE_METERS).with_skins(skins, [WAVE_NUMBER; 2]);
    let quality = Quality { ray_meters: WAVE_METERS / 6.0, bounces };
    let solver = Solver::new(&gpu, &passes, &scatterer, quality, 1).unwrap();

    directions
        .iter()
        .enumerate()
        .map(|(seed, toward)| {
            let toward = toward.normalize();
            let view = View { toward, looks: vec![toward.extend(WAVE_NUMBER)], bands: 1, seed: seed as u32 };

            solver.measure(&view).unwrap()[0]
        })
        .collect()
}

fn decibels(ratio: f32) -> f32 {
    10.0 * ratio.max(1e-9).log10()
}

fn quad([a, b, c, d]: [Vec3; 4]) -> [Surface; 2] {
    [[a, b, c], [a, c, d]].map(Surface::metal)
}

/// A sheet of these sides about the origin, square to x.
fn plate(high: f32, wide: f32) -> Vec<Surface> {
    let (y, z) = (Vec3::Y * high * 0.5, Vec3::Z * wide * 0.5);

    quad([-y - z, y - z, y + z, z - y]).to_vec()
}

fn sphere(radius: f32, rings: usize) -> Vec<Surface> {
    let point = |ring: usize, turn: usize| {
        let (polar, around) =
            (PI * ring as f32 / rings as f32, TAU * (turn % (2 * rings)) as f32 / (2 * rings) as f32);

        Vec3::new(polar.sin() * around.cos(), polar.cos(), polar.sin() * around.sin()) * radius
    };

    (0..rings)
        .flat_map(|ring| (0..2 * rings).map(move |turn| (ring, turn)))
        .flat_map(|(ring, turn)| {
            quad([point(ring, turn), point(ring, turn + 1), point(ring + 1, turn + 1), point(ring + 1, turn)])
        })
        .collect()
}

fn assert_decibels(found: f32, known: f32, within: f32, what: &str) {
    let off = decibels(found / known);

    assert!(off.abs() <= within, "{what}: {found} m², not {known} m²: {off:.2} dB off");
}

#[test]
fn plate_square_on() {
    let area = 0.3 * 0.2;
    let known = 4.0 * PI * area * area / WAVE_METERS.powi(2);

    for echo in echoes(plate(0.3, 0.2), &[Vec3::X, Vec3::NEG_X], 3) {
        for polarization in 0..2 {
            assert_decibels(echo.square_meters(polarization), known, 0.1, "plate");
        }
    }
}

#[test]
fn plate_from_the_side_follows_the_sinc_of_physical_optics() {
    // Between its lobes the edges matter, so at the tops of the first ones
    let angles = [0.071f32, 0.123, 0.174];
    let directions = angles.map(|angle| Vec3::new(angle.cos(), 0.0, angle.sin()));

    for (echo, angle) in echoes(plate(0.3, 0.3), &directions, 1).iter().zip(angles) {
        let phase = WAVE_NUMBER * 0.3 * angle.sin();
        let known = 4.0 * PI * (0.09 * angle.cos() * phase.sin() / phase).powi(2) / WAVE_METERS.powi(2);
        let mean = (echo.square_meters(0) + echo.square_meters(1)) * 0.5;

        assert_decibels(mean, known, 0.5, &format!("plate at {angle}"));
    }
}

#[test]
fn sphere_is_as_large_as_its_shadow() {
    let directions = [Vec3::X, Vec3::new(0.3, 0.5, -0.7), Vec3::new(-0.6, 0.1, 0.8)];

    for echo in echoes(sphere(0.5, 200), &directions, 3) {
        assert_decibels(echo.square_meters(0), PI * 0.25, 0.5, "sphere");
        assert_decibels(echo.square_meters(1), PI * 0.25, 0.5, "sphere");
    }
}

#[test]
fn two_walls_send_a_wave_back_from_any_angle_between_them() {
    let (side, high) = (0.3, 0.3);
    let z = Vec3::Z * high;
    let floor = quad([Vec3::ZERO, Vec3::X * side, Vec3::X * side + z, z]);
    let wall = quad([Vec3::ZERO, Vec3::Y * side, Vec3::Y * side + z, z]);

    for degrees in [45.0f32, 35.0, 25.0] {
        let angle = degrees.to_radians();
        let echo = echoes([floor, wall].concat(), &[Vec3::new(angle.cos(), angle.sin(), 0.0)], 4)[0];
        // What of the two walls is lit by way of the other
        let area = 2.0 * side * high * angle.sin().min(angle.cos());
        let known = 4.0 * PI * area * area / WAVE_METERS.powi(2);

        assert_decibels(echo.square_meters(0), known, 1.0, &format!("two walls at {degrees}°, horizontal"));
        assert_decibels(echo.square_meters(1), known, 1.0, &format!("two walls at {degrees}°, vertical"));
    }
}

#[test]
fn three_walls_send_a_wave_back_along_their_diagonal() {
    let side = 0.3;
    let (x, y, z) = (Vec3::X * side, Vec3::Y * side, Vec3::Z * side);
    let walls = [[x, y], [y, z], [z, x]].map(|[a, b]| Surface::metal([Vec3::ZERO, a, b])).to_vec();
    let known = 4.0 * PI * side.powi(4) / (3.0 * WAVE_METERS.powi(2));
    let echo = echoes(walls, &[Vec3::ONE], 5)[0];

    assert_decibels(echo.square_meters(0), known, 1.0, "three walls, horizontal");
    assert_decibels(echo.square_meters(1), known, 1.0, "three walls, vertical");
}

#[test]
fn an_edge_along_the_field_sends_back_what_theory_says() {
    // Edge on, only the near edge of a plate is lit, and physical optics has nothing. A
    // half plane's edge then gives L²/π to a field along it
    let echo = echoes(plate(0.6, 0.6), &[Vec3::new(0.02, 0.0, 1.0)], 1)[0];
    let known = 0.36 / PI;

    // Vertical is along the edge
    assert_decibels(echo.square_meters(1), known, 1.5, "edge");
}

/// Of a slab of this many wavelengths, over how long a wave is in it.
fn slab(waves: f64, permittivity: f64) -> Layer {
    Layer::Slab {
        millimeters: waves * f64::from(WAVE_METERS) * 1e3 / permittivity.sqrt(),
        constants: vec![Constants {
            gigahertz: 10.0,
            permittivity: [permittivity, 0.0],
            permeability: [1.0, 0.0],
        }],
    }
}

fn skin(behind: Behind, layers: Vec<Layer>) -> Skin {
    Skin { material: "*".into(), behind, layers }
}

fn of_skin(surfaces: impl IntoIterator<Item = Surface>, skin: u32) -> Vec<Surface> {
    surfaces.into_iter().map(|surface| Surface { skin, ..surface }).collect()
}

#[test]
fn a_film_that_conducts_well_is_as_good_as_metal() {
    let side = 0.3;
    let (x, y, z) = (Vec3::X * side, Vec3::Y * side, Vec3::Z * side);
    let walls = || [[x, y], [y, z], [z, x]].map(|[a, b]| Surface::metal([Vec3::ZERO, a, b]));
    let film = skin(Behind::Air, vec![Layer::Film { ohms_per_square: 1e-3 }]);
    let directions = [Vec3::ONE, Vec3::new(1.0, 0.7, 0.4), Vec3::new(0.3, 0.2, 1.0)];
    let metal = echoes(walls().to_vec(), &directions, 5);
    let filmed = echoes_with(of_skin(walls(), 1), &[film], &directions, 5);

    for (metal, filmed) in metal.iter().zip(&filmed) {
        for polarization in 0..2 {
            assert_decibels(
                filmed.power(polarization),
                metal.power(polarization),
                0.2,
                "three walls of film",
            );
        }
    }
}

#[test]
fn a_salisbury_screen_hides_a_plate_at_its_own_wave_only() {
    let film = Layer::Film { ohms_per_square: 376.73 };
    let bare = echoes(plate(0.3, 0.3), &[Vec3::X], 1)[0].power(0);
    let echo = |waves| {
        let screen = skin(Behind::Metal, vec![film.clone(), slab(waves, 1.0)]);

        echoes_with(of_skin(plate(0.3, 0.3), 1), &[screen], &[Vec3::X], 1)[0].power(0)
    };

    assert!(decibels(echo(0.25) / bare) < -40.0, "a quarter of a wave: {}", echo(0.25) / bare);
    assert_decibels(echo(0.5), bare, 0.1, "half a wave");
}

#[test]
fn sees_a_corner_through_glass_of_half_a_wave() {
    let (side, z) = (0.3, Vec3::Z * 0.3);
    let floor = quad([Vec3::ZERO, Vec3::X * side, Vec3::X * side + z, z]);
    let wall = quad([Vec3::ZERO, Vec3::Y * side, Vec3::Y * side + z, z]);
    let toward = Vec3::new(1.0, 1.0, 0.0);
    // Leaning, so that its own flash goes elsewhere, and wider than the corner
    let (across, up) = (Vec3::new(1.0, -1.0, 0.0) + toward * 0.25, z / 0.3 + toward * 0.25);
    let middle = toward * 0.6 + z * 0.5;
    let pane = quad([-across - up, across - up, across + up, up - across].map(|at| middle + at * 0.8));
    let echo = |waves| {
        let glass = skin(Behind::Air, vec![slab(waves, 4.0)]);
        let surfaces = [of_skin(pane, 1), floor.to_vec(), wall.to_vec()].concat();

        echoes_with(surfaces, &[glass], &[toward + Vec3::Z * 0.1], 6)[0]
    };
    let bare = echoes([floor, wall].concat(), &[toward + Vec3::Z * 0.1], 6)[0];

    for polarization in 0..2 {
        let bare = bare.power(polarization);
        // A quarter of a wave of it lets 16/25 of the power through, each way
        let known = bare * (16.0f32 / 25.0).powi(2);

        assert_decibels(echo(0.5).power(polarization), bare, 0.6, "half a wave of glass");
        assert_decibels(echo(0.25).power(polarization), known, 0.6, "a quarter of a wave of glass");
    }
}

#[test]
fn a_wave_creeps_round_a_small_sphere_as_mie_has_it() {
    // Its radius in waves over 2π, and its size over πr², from Mie's exact series
    for (size, known) in [(5.0, 0.68), (6.0, 1.15), (8.0, -0.30), (10.0, -0.32)] {
        let radius = size / WAVE_NUMBER;
        let echo = echoes(sphere(radius, 90), &[Vec3::new(0.3, 0.5, -0.7)], 1)[0];

        for polarization in 0..2 {
            let found = echo.power(polarization) / (PI * radius * radius);

            assert!((decibels(found) - known).abs() < 0.6, "{size}: {:.2}, not {known} dB", decibels(found));
        }
    }
}

/// Seen along its chord, with its edges along z. Its skin is 4° past the horizon at the far one.
fn lens(radius: f32, half_radians: f32, span: f32) -> Vec<Surface> {
    let point = |part: usize, side: f32, z: f32| {
        let angle = half_radians * (part as f32 / 32.0 - 1.0);
        let height = if part.is_multiple_of(64) { 0.0 } else { angle.cos() - half_radians.cos() };

        Vec3::new(radius * angle.sin(), side * radius * height, z)
    };

    (0..64)
        .flat_map(|part| {
            [-1.0, 1.0].map(|side| {
                let z = span * 0.5 * side;

                quad([
                    point(part, side, -z),
                    point(part + 1, side, -z),
                    point(part + 1, side, z),
                    point(part, side, z),
                ])
            })
        })
        .flatten()
        .collect()
}

#[test]
fn a_wave_clings_to_the_skin_as_far_as_an_edge_past_the_horizon() {
    let (radius, half_radians, span) = (2.0, 0.07, 0.4);
    let echo = echoes(lens(radius, half_radians, span), &[Vec3::X], 1)[0];
    // A field along the edges has its echo from the near one, and does not cling
    let sheet = span * span / PI;
    // One square to them has it from the far one: both sides, there and back, by Fock's function
    let turned = (WAVE_NUMBER * radius / 2.0).cbrt() * half_radians;
    let left = 0.915 * (-0.8823 * turned).exp() * (1.0 - 0.235 * (-2.0 * turned).exp());

    assert_decibels(echo.power(0), sheet, 0.6, "a field along the edges");
    assert_decibels(echo.power(1), sheet * (2.0 * left * left).powi(2), 1.0, "a field square to them");
}
