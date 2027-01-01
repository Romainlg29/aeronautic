//! Measures views of a scatterer on the GPU.
use crate::looks::{Random, View};
use crate::passes::{GpuView, Passes, Programs};
use crate::scatterer::Scatterer;
use aeronautic_airframe::{Error, Gpu};
use bytemuck::Zeroable;
use glam::Vec3;
use wgpu::BufferUsages;

/// How many of the GPU's invocations each keep sums of their own.
const MOST_INVOCATIONS: u32 = 16_384;
/// Two halves of two polarizations, each a complex number of 8 bytes.
const SUMS_PER_LOOK: u32 = 4;
const SUM_BYTES: u64 = 8;
const MOST_SUM_BYTES: u64 = 256 << 20;
/// Facets, edges or rays that an invocation takes in one dispatch. Few, as Windows
/// stops a GPU that is busy for two seconds.
const STEPS: u32 = 4;
const DISPATCHES_PER_SUBMIT: usize = 8;
const WORKGROUP: u32 = 64;
/// As in `bounces_skins.wgsl`.
const NUMBERS: u32 = 8;

/// What a wave is followed with.
#[derive(Clone, Copy, Debug, PartialEq)]
pub struct Quality {
    /// The side of a tube of rays
    pub ray_meters: f32,
    /// How often a ray is thrown back before it is given up
    pub bounces: u32,
}

/// What comes back for one look: complex amplitudes, whose square is in square metres.
/// The halves are measured with rays at other places. Each has errors of its own, so the
/// product of the two has none on average, where a square would always be too large.
#[derive(Clone, Copy, Debug, PartialEq, bytemuck::Pod, Zeroable)]
#[repr(C)]
pub struct Echo {
    /// By half and polarization: horizontal, then vertical
    pub halves: [[[f32; 2]; 2]; 2],
}

impl Echo {
    /// The cross-section with one polarization, free of the rays' own noise on average.
    /// One alone can be a little below 0.
    pub fn square_meters(&self, polarization: usize) -> f32 {
        let [a, b] = self.halves.map(|half| half[polarization]);

        a[0] * b[0] + a[1] * b[1]
    }

    /// The same as the square of both halves' mean, never below 0.
    pub fn power(&self, polarization: usize) -> f32 {
        let [a, b] = self.halves.map(|half| half[polarization]);

        ((a[0] + b[0]).powi(2) + (a[1] + b[1]).powi(2)) * 0.25
    }
}

pub struct Solver<'a> {
    gpu: &'a Gpu,
    passes: &'a Passes,
    scatterer: &'a Scatterer,
    quality: Quality,
    looks: u32,
    invocations: u32,
    view_stride: u64,
    look_buffer: wgpu::Buffer,
    totals: wgpu::Buffer,
    readback: wgpu::Buffer,
    scene: Scene,
}

/// What stays on the GPU between views.
struct Scene {
    nodes: wgpu::Buffer,
    triangles: wgpu::Buffer,
    /// In parts, as many as a GPU lets a buffer have
    normals: wgpu::Buffer,
    facets: Vec<(wgpu::Buffer, u32)>,
    edges: Vec<(wgpu::Buffer, u32)>,
    sums: wgpu::Buffer,
    responses: wgpu::Buffer,
}

/// One dispatch: a program, and what of it to do.
struct Job<'a> {
    pipeline: &'a wgpu::ComputePipeline,
    subject: &'a wgpu::Buffer,
    view: GpuView,
}

impl<'a> Solver<'a> {
    /// `looks` is how many each view has.
    pub fn new(
        gpu: &'a Gpu,
        passes: &'a Passes,
        scatterer: &'a Scatterer,
        quality: Quality,
        looks: usize,
    ) -> Result<Self, Error> {
        let limits = gpu.device.limits();
        let look_bytes = looks as u64 * u64::from(SUMS_PER_LOOK) * SUM_BYTES;
        let most = limits.max_storage_buffer_binding_size.min(limits.max_buffer_size);
        let invocations = (most.min(MOST_SUM_BYTES) / look_bytes).min(u64::from(MOST_INVOCATIONS)) as u32
            / WORKGROUP
            * WORKGROUP;
        let largest = size_of_val(&scatterer.normals[..]) as u64;

        if invocations == 0 || largest > most {
            return Err(Error::new(format!(
                "{} lets a buffer have {most} bytes, too few for this model and these bands",
                gpu.name
            )));
        }
        let buffer = |label, size, usage| {
            gpu.device.create_buffer(&wgpu::BufferDescriptor {
                label: Some(label),
                size,
                usage,
                mapped_at_creation: false,
            })
        };
        let storage = BufferUsages::STORAGE;

        Ok(Self {
            gpu,
            passes,
            scatterer,
            quality,
            looks: looks as u32,
            invocations,
            view_stride: u64::from(limits.min_uniform_buffer_offset_alignment)
                .max(size_of::<GpuView>() as u64)
                .next_multiple_of(u64::from(limits.min_uniform_buffer_offset_alignment)),
            look_buffer: buffer("looks", looks as u64 * 16, storage | BufferUsages::COPY_DST),
            totals: buffer("totals", look_bytes, storage | BufferUsages::COPY_SRC),
            readback: buffer("readback", look_bytes, BufferUsages::COPY_DST | BufferUsages::MAP_READ),
            scene: Scene {
                nodes: filled(gpu, "nodes", &scatterer.bvh.nodes),
                triangles: filled(gpu, "triangles", &scatterer.triangles),
                normals: filled(gpu, "normals", &scatterer.normals),
                facets: in_parts(gpu, "facets", &scatterer.facets, most),
                edges: in_parts(gpu, "edges", &scatterer.edges, most),
                responses: filled(gpu, "responses", &scatterer.responses),
                sums: buffer("sums", look_bytes * u64::from(invocations), storage),
            },
        })
    }

    /// What comes back for each of a view's looks.
    pub fn measure(&self, view: &View) -> Result<Vec<Echo>, Error> {
        assert_eq!(view.looks.len(), self.looks as usize, "looks");
        self.gpu.queue.write_buffer(&self.look_buffer, 0, bytemuck::cast_slice(&view.looks));
        for jobs in self.jobs(view).chunks(DISPATCHES_PER_SUBMIT) {
            self.submit(jobs);
        }

        self.read()
    }

    fn jobs(&self, view: &View) -> Vec<Job<'_>> {
        let mut random = Random::new(view.seed);
        let horizontal = level(view.toward);
        let whole = GpuView {
            toward: view.toward,
            invocations: self.invocations,
            horizontal,
            steps: STEPS,
            vertical: view.toward.cross(horizontal),
            looks: self.looks,
            bounces: self.quality.bounces,
            seed: view.seed,
            end_look: self.looks,
            ..GpuView::zeroed()
        };
        let programs = self.programs();
        let bands = of_bands(view, whole);
        let mut jobs = Vec::new();
        let mut add = |pipeline, subject, view: GpuView| {
            jobs.extend((0..view.count).step_by((self.invocations * STEPS) as usize).map(|first| Job {
                pipeline,
                subject,
                view: GpuView { first, ..view },
            }));
        };
        for (facets, count) in &self.scene.facets {
            // Each part at other random places
            let seed = random.whole();

            add(&programs.facets, facets, GpuView { count: *count, seed, ..whole });
        }
        for (edges, count) in &self.scene.edges {
            add(&programs.edges, edges, GpuView { count: *count, ..whole });
        }
        let count = self.scatterer.triangles.len() as u32;

        for band in &bands {
            add(&programs.creeping, &self.scene.normals, GpuView { count, ..*band });
        }
        if self.quality.bounces > 1 {
            for half in 0..2 {
                let grid = GpuView { half, ..self.grid(whole, &mut random) };

                // Rays off metal serve all bands at once
                if self.scatterer.responses.is_empty() {
                    add(&programs.bounces, &self.scene.triangles, grid);
                    continue;
                }
                for GpuView { first_look, end_look, least_number, number_step, .. } in bands.iter().copied() {
                    let grid = GpuView { first_look, end_look, least_number, number_step, ..grid };

                    add(&programs.bounces, &self.scene.triangles, grid);
                }
            }
        }

        jobs
    }

    fn programs(&self) -> &Programs {
        self.passes.programs(self.gpu, !self.scatterer.responses.is_empty())
    }

    /// Lays a grid of rays over the scatterer, turned and moved at random: what its
    /// pixels cut off at an edge then differs from one to the next.
    fn grid(&self, view: GpuView, random: &mut Random) -> GpuView {
        let (sine, cosine) = (random.part() * std::f32::consts::TAU).sin_cos();
        let right = view.horizontal * cosine + view.vertical * sine;
        let down = view.vertical * cosine - view.horizontal * sine;
        let (least, greatest) = (self.scatterer.least, self.scatterer.greatest);
        let (middle, half_size) = ((least + greatest) * 0.5, (greatest - least) * 0.5);
        let reach = |axis: Vec3| half_size.dot(axis.abs());
        let pixel = self.quality.ray_meters;
        let [columns, rows] = [right, down].map(|axis| (2.0 * reach(axis) / pixel).ceil() as u32 + 1);
        let corner = middle + view.toward * (reach(view.toward) + 1.0)
            - right * (reach(right) + random.part() * pixel)
            - down * (reach(down) + random.part() * pixel);

        GpuView { right: right * pixel, down: down * pixel, corner, columns, count: columns * rows, ..view }
    }

    fn submit(&self, jobs: &[Job]) {
        let views = self.views(jobs.iter().map(|job| job.view));
        let mut encoder = self.gpu.device.create_command_encoder(&Default::default());
        let mut pass = encoder.begin_compute_pass(&Default::default());

        for (index, job) in jobs.iter().enumerate() {
            let bindings = self.bindings(&self.passes.reading, &views, job.subject);
            let ahead = (job.view.count - job.view.first).min(self.invocations);

            pass.set_pipeline(job.pipeline);
            pass.set_bind_group(0, &bindings, &[(index as u64 * self.view_stride) as u32]);
            pass.dispatch_workgroups(ahead.div_ceil(WORKGROUP), 1, 1);
        }
        drop(pass);
        self.gpu.queue.submit([encoder.finish()]);
    }

    /// Adds up all invocations' sums and brings them here.
    fn read(&self) -> Result<Vec<Echo>, Error> {
        let view = GpuView { invocations: self.invocations, looks: self.looks, ..GpuView::zeroed() };
        let views = self.views([view].into_iter());
        let bindings = self.bindings(&self.passes.writing, &views, &self.totals);
        let mut encoder = self.gpu.device.create_command_encoder(&Default::default());
        let mut pass = encoder.begin_compute_pass(&Default::default());

        pass.set_pipeline(&self.passes.totals);
        pass.set_bind_group(0, &bindings, &[0]);
        pass.dispatch_workgroups((self.looks * SUMS_PER_LOOK).div_ceil(WORKGROUP), 1, 1);
        drop(pass);
        encoder.copy_buffer_to_buffer(&self.totals, 0, &self.readback, 0, None);
        self.gpu.queue.submit([encoder.finish()]);
        self.readback.map_async(wgpu::MapMode::Read, .., |_| {});
        self.gpu
            .device
            .poll(wgpu::PollType::wait_indefinitely())
            .map_err(|error| Error::new(format!("the GPU stopped: {error}")))?;
        let bytes = self
            .readback
            .get_mapped_range(..)
            .map_err(|error| Error::new(format!("the GPU gave nothing back: {error}")))?;
        let echoes = bytemuck::pod_collect_to_vec(&bytes);

        drop(bytes);
        self.readback.unmap();

        Ok(echoes)
    }

    fn views(&self, views: impl ExactSizeIterator<Item = GpuView>) -> wgpu::Buffer {
        let mut bytes = vec![0; views.len() * self.view_stride as usize];

        for (place, view) in bytes.chunks_mut(self.view_stride as usize).zip(views) {
            place[..size_of::<GpuView>()].copy_from_slice(bytemuck::bytes_of(&view));
        }
        let buffer = self.gpu.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("views"),
            size: bytes.len() as u64,
            usage: BufferUsages::UNIFORM | BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        self.gpu.queue.write_buffer(&buffer, 0, &bytes);

        buffer
    }

    fn bindings(
        &self,
        layout: &wgpu::BindGroupLayout,
        views: &wgpu::Buffer,
        subject: &wgpu::Buffer,
    ) -> wgpu::BindGroup {
        let view = wgpu::BufferBinding {
            buffer: views,
            offset: 0,
            size: wgpu::BufferSize::new(size_of::<GpuView>() as u64),
        };
        let buffers = [
            &self.scene.nodes,
            &self.scene.triangles,
            &self.look_buffer,
            &self.scene.sums,
            subject,
            &self.scene.responses,
        ];
        let entries: Vec<_> = std::iter::once(wgpu::BindingResource::Buffer(view))
            .chain(buffers.map(|buffer| buffer.as_entire_binding()))
            .enumerate()
            .map(|(binding, resource)| wgpu::BindGroupEntry { binding: binding as u32, resource })
            .collect();

        self.gpu.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: None,
            layout,
            entries: &entries,
        })
    }
}

/// The same view for each band's looks alone, with the wave numbers that a ray keeps fields for.
fn of_bands(view: &View, whole: GpuView) -> Vec<GpuView> {
    let per_band = view.looks.len() / view.bands;

    (0..view.bands)
        .map(|band| {
            let first = band * per_band;
            let numbers = view.looks[first..first + per_band].iter().map(|look| look.w);
            let (least, greatest) = numbers.fold((f32::INFINITY, 0f32), |(least, greatest), number| {
                (least.min(number), greatest.max(number))
            });

            GpuView {
                first_look: first as u32,
                end_look: (first + per_band) as u32,
                least_number: least,
                number_step: ((greatest - least) / (NUMBERS - 1) as f32).max(1e-3),
                ..whole
            }
        })
        .collect()
}

/// The horizontal of a radar that looks at a level aircraft: square to the beam and to up.
fn level(toward: Vec3) -> Vec3 {
    let level = Vec3::Y.cross(toward);

    // Straight above or below, the aircraft's own span
    if level.length_squared() < 1e-8 { Vec3::Z } else { level.normalize() }
}

/// Buffers of at most so many bytes, and how many things are in each.
fn in_parts<T: bytemuck::Pod>(
    gpu: &Gpu,
    label: &str,
    things: &[T],
    most_bytes: u64,
) -> Vec<(wgpu::Buffer, u32)> {
    let most = (most_bytes as usize / size_of::<T>()).max(1);

    things.chunks(most).map(|part| (filled(gpu, label, part), part.len() as u32)).collect()
}

/// A buffer with these things in it. It has at least one, as a GPU has no empty ones.
fn filled<T: bytemuck::Pod>(gpu: &Gpu, label: &str, things: &[T]) -> wgpu::Buffer {
    let nothing = [T::zeroed()];
    let things = if things.is_empty() { &nothing } else { things };
    let buffer = gpu.device.create_buffer(&wgpu::BufferDescriptor {
        label: Some(label),
        size: size_of_val(things) as u64,
        usage: BufferUsages::STORAGE | BufferUsages::COPY_DST,
        mapped_at_creation: false,
    });

    gpu.queue.write_buffer(&buffer, 0, bytemuck::cast_slice(things));

    buffer
}
