//! Compares the solver with what was measured in a chamber: `docs/design/radar-cross-section.md`,
//! "Checked against measurements", says where the files come from.
//!
//! measured <almond:meters | plate:wide,high,thick | coated:wide,high,thick | mesh.inp:meters> <measured.H.txt>...
use aeronautic_airframe::Gpu;
use aeronautic_radar_capture::facets::Surface;
use aeronautic_radar_capture::layers::{Skin, read_skins};
use aeronautic_radar_capture::looks::View;
use aeronautic_radar_capture::passes::Passes;
use aeronautic_radar_capture::scatterer::Scatterer;
use aeronautic_radar_capture::solver::{Quality, Solver};
use glam::Vec3;
use std::f32::consts::{PI, TAU};

fn main() {
    let mut arguments = std::env::args().skip(1);
    let shape = arguments.next().expect("a shape");
    let surfaces = surfaces(&shape);
    let gpu = Gpu::open().unwrap();
    let passes = Passes::new(&gpu);
    let is_verbose = std::env::var("VERBOSE").is_ok();

    println!("{shape}: {} triangles", surfaces.len());
    for file in arguments {
        let rows = read(&file);
        let gigahertz = rows[0][0] * 1e-9;
        let number = TAU * rows[0][0] / 299_792_458.0;
        let wave = TAU / number;
        let scatterer = Scatterer::new(surfaces.clone(), wave).with_skins(&skins(), [number, number * 1.001]);
        let quality = Quality { ray_meters: wave / 8.0, bounces: 8 };
        let solver = Solver::new(&gpu, &passes, &scatterer, quality, 1).unwrap();
        let polarization = usize::from(file.contains(".V."));
        let mut found = Vec::new();

        for row in rows.iter().filter(|row| row[2].fract().abs() < 1e-3) {
            let angle = row[2].to_radians();
            let toward = Vec3::new(angle.cos(), 0.0, -angle.sin());
            let view =
                View { toward, looks: vec![toward.extend(number)], bands: 1, seed: found.len() as u32 };

            found.push((
                row[2],
                10f32.powf(row[3] * 0.1),
                solver.measure(&view).unwrap()[0].power(polarization),
            ));
        }
        let name = file.rsplit('/').next().unwrap();

        report(name, gigahertz, &found, is_verbose);
    }
}

/// How far off the means over 10° are, as those are what a file of the capture holds.
fn report(name: &str, gigahertz: f32, found: &[(f32, f32, f32)], is_verbose: bool) {
    let mean = |of: fn(&(f32, f32, f32)) -> f32, part: &[(f32, f32, f32)]| {
        10.0 * (part.iter().map(of).sum::<f32>() / part.len() as f32).log10()
    };
    let last = found.last().unwrap().0;
    let parts: Vec<_> = (0..(last / 10.0).round() as usize)
        .map(|part| {
            let from = part as f32 * 10.0;
            let inside: Vec<_> =
                found.iter().copied().filter(|row| (from..=from + 10.0).contains(&row.0)).collect();

            (from, mean(|row| row.1, &inside), mean(|row| row.2, &inside))
        })
        .collect();
    let off = |part: &(f32, f32, f32)| part.2 - part.1;
    let mut sizes: Vec<f32> = parts.iter().map(|part| off(part).abs()).collect();

    sizes.sort_by(f32::total_cmp);
    let bias = parts.iter().map(off).sum::<f32>() / parts.len() as f32;
    let all = sizes.iter().sum::<f32>() / sizes.len() as f32;

    println!(
        "{name:34} {gigahertz:5.2} GHz: off by {all:4.1} dB, at most {:4.1}, median {:4.1}, bias {bias:+5.1}",
        sizes[sizes.len() - 1],
        sizes[sizes.len() / 2]
    );
    if is_verbose {
        for part in &parts {
            println!("  {:3}° {:6.1} {:6.1} {:+5.1}", part.0, part.1, part.2, off(part));
        }
    }
}

fn read(file: &str) -> Vec<[f32; 4]> {
    let text = std::fs::read_to_string(file).unwrap_or_else(|error| panic!("{file}: {error}"));

    text.lines()
        .filter_map(|line| {
            let numbers: Vec<f32> = line.split_whitespace().filter_map(|word| word.parse().ok()).collect();

            numbers.try_into().ok()
        })
        .collect()
}

/// What the whole shape is made of: a file in SKINS, or metal.
fn skins() -> Vec<Skin> {
    std::env::var("SKINS").map_or(Vec::new(), |path| read_skins(path.as_ref()).unwrap())
}

fn surfaces(shape: &str) -> Vec<Surface> {
    let (name, sizes) = shape.rsplit_once(':').expect("a shape and its size");
    let sizes: Vec<f32> = sizes.split(',').map(|size| size.parse().unwrap()).collect();
    let corners = match name {
        "almond" => almond(sizes[0]),
        "sphere" => sheet(90, 180, |down, around| {
            let (sine, cosine) = (down * PI).sin_cos();
            let (z, x) = (around * TAU).sin_cos();

            Vec3::new(sine * x, cosine, sine * z) * sizes[0]
        }),
        "plate" | "coated" => block(sizes[0], sizes[1], sizes[2]),
        file => mesh(file, sizes[0]),
    };

    // Of a coated plate only the front has the skin
    let front = if name == "coated" { sizes[2] * 0.49 } else { f32::NEG_INFINITY };
    let has_skins = !skins().is_empty();

    corners
        .into_iter()
        .map(|corners| {
            let is_coated = has_skins && corners.iter().all(|corner| corner.x > front);

            Surface { skin: u32::from(is_coated), ..Surface::metal(corners) }
        })
        .collect()
}

/// A grid of points, as triangles.
fn sheet(across: usize, around: usize, point: impl Fn(f32, f32) -> Vec3) -> Vec<[Vec3; 3]> {
    let at = |i: usize, j: usize| point(i as f32 / across as f32, j as f32 / around as f32);

    (0..across * around)
        .flat_map(|cell| {
            let (i, j) = (cell / around, cell % around);
            let [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];

            [[a, b, c], [a, c, d]]
        })
        .filter(|[a, b, c]| (*b - *a).cross(*c - *a).length() > 1e-12)
        .collect()
}

/// The benchmark's own formulas, its tip to +x.
fn almond(length: f32) -> Vec<[Vec3; 3]> {
    let half = |is_front: bool| {
        sheet(120, 160, move |along, around| {
            // Finer toward both ends
            let along = (along * PI * 0.5).sin();
            let (sine, cosine) = (around * TAU).sin_cos();
            let (x, wide, thick) = if is_front {
                let t = along * 0.583_333;
                let size = ((1.0 - (t / 2.083_35).powi(2)).sqrt() - 0.96).max(0.0);

                (t, 4.833_45 * size, 1.611_148 * size)
            } else {
                let size = (1.0 - along * along).max(0.0).sqrt();

                (-along * 0.416_667, 0.193_333 * size, 0.064_444 * size)
            };

            Vec3::new(x, thick * sine, -wide * cosine) * length
        })
    };

    [half(true), half(false)].concat()
}

/// A plate that faces x.
fn block(wide: f32, high: f32, thick: f32) -> Vec<[Vec3; 3]> {
    let corner = |at: usize| {
        let sign = |bit: usize| if at & bit == 0 { -0.5 } else { 0.5 };

        Vec3::new(thick * sign(1), high * sign(2), wide * sign(4))
    };

    [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]]
        .into_iter()
        .flat_map(|[a, b, c, d]| [[a, b, c], [a, c, d]])
        .map(|corners| corners.map(corner))
        .collect()
}

/// A mesh of the benchmark, made this long.
fn mesh(file: &str, length: f32) -> Vec<[Vec3; 3]> {
    let text = std::fs::read_to_string(file).unwrap_or_else(|error| panic!("{file}: {error}"));
    let mut lines = text
        .lines()
        .map(|line| line.split_whitespace().filter_map(|word| word.parse::<f64>().ok()).collect::<Vec<_>>());
    let counts = lines.next().unwrap();
    let points: Vec<Vec3> = lines
        .by_ref()
        .take(counts[0] as usize)
        .map(|at| {
            let [x, y, z] = at[at.len() - 3..] else { panic!("a point without three numbers") };

            Vec3::new(x as f32, z as f32, -y as f32)
        })
        .collect();
    let (least, greatest) =
        points.iter().fold((f32::INFINITY, f32::NEG_INFINITY), |(least, greatest), at| {
            (least.min(at.x), greatest.max(at.x))
        });
    let scale = length / (greatest - least);

    lines
        .take(counts[1] as usize)
        .map(|at| [3, 2, 1].map(|from| points[at[at.len() - from] as usize - 1] * scale))
        .collect()
}
