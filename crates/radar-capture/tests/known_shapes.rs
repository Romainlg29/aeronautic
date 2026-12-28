//! Shapes whose cross-section is known in closed form, or measured to be.
use aeronautic_airframe::Gpu;
use aeronautic_radar_capture::facets::Surface;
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
    let gpu = Gpu::open().expect("a GPU, or mesa-vulkan-drivers");
    let passes = Passes::new(&gpu);
    let scatterer = Scatterer::new(surfaces, WAVE_METERS);
    let quality = Quality { ray_meters: WAVE_METERS / 6.0, bounces };
    let solver = Solver::new(&gpu, &passes, &scatterer, quality, 1).unwrap();

    directions
        .iter()
        .enumerate()
        .map(|(seed, toward)| {
            let toward = toward.normalize();
            let view = View { toward, looks: vec![toward.extend(WAVE_NUMBER)], seed: seed as u32 };

            solver.measure(&view).unwrap()[0]
        })
        .collect()
}

fn decibels(ratio: f32) -> f32 {
    10.0 * ratio.max(1e-9).log10()
}

fn quad([a, b, c, d]: [Vec3; 4]) -> [Surface; 2] {
    [[a, b, c], [a, c, d]].map(|corners| Surface { corners, reflection: 1.0 })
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
    let walls = [[x, y], [y, z], [z, x]]
        .map(|[a, b]| Surface { corners: [Vec3::ZERO, a, b], reflection: 1.0 })
        .to_vec();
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
