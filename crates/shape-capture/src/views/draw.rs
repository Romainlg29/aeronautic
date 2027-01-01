use super::{Bounds, DepthView, Triangle};
use crate::Error;
use wgpu::util::DeviceExt;

const FORMAT: wgpu::TextureFormat = wgpu::TextureFormat::Depth32Float;

/// The box is drawn between these depths, so that what is cleared to 0 or 1 is nothing.
const NEAREST: f64 = 0.25;
const DEPTH: f64 = 0.5;

/// Which surface a pass keeps.
#[derive(Clone, Copy)]
enum Kept {
    Nearest,
    Furthest,
}

impl Kept {
    fn compare(self) -> wgpu::CompareFunction {
        match self {
            Self::Nearest => wgpu::CompareFunction::Less,
            Self::Furthest => wgpu::CompareFunction::Greater,
        }
    }

    fn cleared(self) -> f32 {
        match self {
            Self::Nearest => 1.0,
            Self::Furthest => 0.0,
        }
    }
}

/// How the two kinds of primitive are drawn, for one kept surface.
struct Pipelines {
    kept: Kept,
    fill: wgpu::RenderPipeline,
    sides: wgpu::RenderPipeline,
}

/// A model on the GPU, and what draws it.
pub(super) struct Drawing<'gpu> {
    device: &'gpu wgpu::Device,
    queue: &'gpu wgpu::Queue,
    layout: wgpu::BindGroupLayout,
    pipelines: [Pipelines; 2],
    corners: wgpu::Buffer,
    corner_count: u32,
    sides: wgpu::Buffer,
}

/// What is read back: rows padded as a copy needs them.
struct Readback {
    buffer: wgpu::Buffer,
    row_bytes: u32,
}

fn bytes_of(values: impl Iterator<Item = [u8; 4]>) -> Vec<u8> {
    values.flatten().collect()
}

impl<'gpu> Drawing<'gpu> {
    pub(super) fn new(
        device: &'gpu wgpu::Device,
        queue: &'gpu wgpu::Queue,
        triangles: &[Triangle],
    ) -> Result<Self, Error> {
        // The sides take the most: six indices of four bytes a triangle, and nine floats
        let most = device.limits().max_buffer_size / 36;

        if triangles.len() as u64 > most {
            return Err(Error::TooManyTriangles { most });
        }

        let corner_count = triangles.len() as u32 * 3;
        let buffer = |label, contents: Vec<u8>, usage| {
            device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
                label: Some(label),
                contents: &contents,
                usage,
            })
        };
        let corners = buffer(
            "corners",
            bytes_of(triangles.iter().flatten().flatten().map(|value| value.to_le_bytes())),
            wgpu::BufferUsages::VERTEX,
        );
        let sides = buffer(
            "sides",
            bytes_of((0..corner_count).step_by(3).flat_map(|first| {
                [first, first + 1, first + 1, first + 2, first + 2, first].map(u32::to_le_bytes)
            })),
            wgpu::BufferUsages::INDEX,
        );
        let layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("view"),
            entries: &[wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::VERTEX,
                ty: wgpu::BindingType::Buffer {
                    ty: wgpu::BufferBindingType::Uniform,
                    has_dynamic_offset: false,
                    min_binding_size: None,
                },
                count: None,
            }],
        });
        let pipelines = [Kept::Nearest, Kept::Furthest].map(|kept| Pipelines {
            kept,
            fill: pipeline(device, &layout, kept, wgpu::PrimitiveTopology::TriangleList),
            // A triangle seen edge on covers no pixel's centre, and a thin wing seen from
            // ahead is nothing but such triangles
            sides: pipeline(device, &layout, kept, wgpu::PrimitiveTopology::LineList),
        });

        Ok(Self { device, queue, layout, pipelines, corners, corner_count, sides })
    }

    pub(super) fn view(
        &self,
        bounds: &Bounds,
        axis: usize,
        across: [usize; 2],
        cell_meters: f64,
    ) -> Result<DepthView, Error> {
        let [width, height] = across.map(|along| (bounds.size(along) / cell_meters).ceil() as u32 + 2);
        let origin = across.map(|along| bounds.min[along] - cell_meters);
        let depth_scale = DEPTH / bounds.size(axis).max(1e-6);
        let placing = self.placing(&[
            (across[0], 2.0 / (f64::from(width) * cell_meters), origin[0], -1.0),
            (across[1], -2.0 / (f64::from(height) * cell_meters), origin[1], 1.0),
            (axis, depth_scale, bounds.min[axis], NEAREST),
        ]);
        let mut encoder = self.device.create_command_encoder(&Default::default());
        let readbacks = self
            .pipelines
            .each_ref()
            .map(|pipelines| self.draw(&mut encoder, pipelines, &placing, [width, height]));

        self.queue.submit([encoder.finish()]);

        let read = |readback: &Readback| {
            self.read(readback, width, |depth| {
                if depth <= 0.0 || depth >= 1.0 {
                    f32::NAN
                } else {
                    ((f64::from(depth) - NEAREST) / depth_scale + bounds.min[axis]) as f32
                }
            })
        };
        let [near, far] = readbacks.each_ref().map(read);

        Ok(DepthView {
            axis,
            across,
            width: width as usize,
            height: height as usize,
            origin,
            cell_meters,
            near: near?,
            far: far?,
            gap: None,
        })
    }

    /// The uniform that takes metres to clip space: for each of its axes, the coordinate
    /// it reads, its scale, the metre that is its start and where that goes.
    fn placing(&self, axes: &[(usize, f64, f64, f64); 3]) -> wgpu::BindGroup {
        // Three columns and an offset, each padded to four floats
        let mut uniform = [0.0_f32; 16];

        for (row, (coordinate, scale, start, place)) in axes.iter().enumerate() {
            uniform[coordinate * 4 + row] = *scale as f32;
            uniform[12 + row] = (place - start * scale) as f32;
        }

        let buffer = self.device.create_buffer_init(&wgpu::util::BufferInitDescriptor {
            label: Some("view"),
            contents: &bytes_of(uniform.iter().map(|value| value.to_le_bytes())),
            usage: wgpu::BufferUsages::UNIFORM,
        });

        self.device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("view"),
            layout: &self.layout,
            entries: &[wgpu::BindGroupEntry { binding: 0, resource: buffer.as_entire_binding() }],
        })
    }

    fn draw(
        &self,
        encoder: &mut wgpu::CommandEncoder,
        pipelines: &Pipelines,
        placing: &wgpu::BindGroup,
        [width, height]: [u32; 2],
    ) -> Readback {
        let size = wgpu::Extent3d { width, height, depth_or_array_layers: 1 };
        let texture = self.device.create_texture(&wgpu::TextureDescriptor {
            label: Some("depths"),
            size,
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: FORMAT,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::COPY_SRC,
            view_formats: &[],
            texture_binding_view_dimension: None,
        });
        let target = texture.create_view(&Default::default());

        {
            let mut pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("depths"),
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &target,
                    depth_ops: Some(wgpu::Operations {
                        load: wgpu::LoadOp::Clear(pipelines.kept.cleared()),
                        store: wgpu::StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                ..Default::default()
            });

            pass.set_bind_group(0, placing, &[]);
            pass.set_vertex_buffer(0, self.corners.slice(..));
            pass.set_pipeline(&pipelines.fill);
            pass.draw(0..self.corner_count, 0..1);
            pass.set_index_buffer(self.sides.slice(..), wgpu::IndexFormat::Uint32);
            pass.set_pipeline(&pipelines.sides);
            pass.draw_indexed(0..self.corner_count * 2, 0, 0..1);
        }

        let row_bytes = (width * 4).next_multiple_of(wgpu::COPY_BYTES_PER_ROW_ALIGNMENT);
        let buffer = self.device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("depths read back"),
            size: u64::from(row_bytes) * u64::from(height),
            usage: wgpu::BufferUsages::COPY_DST | wgpu::BufferUsages::MAP_READ,
            mapped_at_creation: false,
        });

        encoder.copy_texture_to_buffer(
            wgpu::TexelCopyTextureInfo {
                texture: &texture,
                mip_level: 0,
                origin: wgpu::Origin3d::ZERO,
                aspect: wgpu::TextureAspect::DepthOnly,
            },
            wgpu::TexelCopyBufferInfo {
                buffer: &buffer,
                layout: wgpu::TexelCopyBufferLayout {
                    offset: 0,
                    bytes_per_row: Some(row_bytes),
                    rows_per_image: None,
                },
            },
            size,
        );

        Readback { buffer, row_bytes }
    }

    fn read(
        &self,
        readback: &Readback,
        width: u32,
        to_meters: impl Fn(f32) -> f32,
    ) -> Result<Vec<f32>, Error> {
        let (sender, receiver) = std::sync::mpsc::channel();

        readback.buffer.map_async(wgpu::MapMode::Read, .., move |result| {
            // Nobody listens any more only if the poll below failed
            let _ = sender.send(result);
        });
        self.device
            .poll(wgpu::PollType::wait_indefinitely())
            .map_err(|error| Error::Gpu(error.to_string()))?;
        receiver
            .recv()
            .map_err(|error| Error::Gpu(error.to_string()))?
            .map_err(|error| Error::Gpu(error.to_string()))?;

        let bytes = readback.buffer.get_mapped_range(..).map_err(|error| Error::Gpu(error.to_string()))?;

        Ok(bytes
            .chunks_exact(readback.row_bytes as usize)
            .flat_map(|row| row[..width as usize * 4].as_chunks().0)
            .map(|texel| to_meters(f32::from_le_bytes(*texel)))
            .collect())
    }
}

fn pipeline(
    device: &wgpu::Device,
    view: &wgpu::BindGroupLayout,
    kept: Kept,
    topology: wgpu::PrimitiveTopology,
) -> wgpu::RenderPipeline {
    let module = device.create_shader_module(wgpu::include_wgsl!("../views.wgsl"));
    let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: Some("views"),
        bind_group_layouts: &[Some(view)],
        immediate_size: 0,
    });

    device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
        label: Some("views"),
        layout: Some(&layout),
        vertex: wgpu::VertexState {
            module: &module,
            entry_point: Some("place"),
            compilation_options: Default::default(),
            buffers: &[Some(wgpu::VertexBufferLayout {
                array_stride: 12,
                step_mode: wgpu::VertexStepMode::Vertex,
                attributes: &wgpu::vertex_attr_array![0 => Float32x3],
            })],
        },
        primitive: wgpu::PrimitiveState { topology, ..Default::default() },
        depth_stencil: Some(wgpu::DepthStencilState {
            format: FORMAT,
            depth_write_enabled: Some(true),
            depth_compare: Some(kept.compare()),
            stencil: Default::default(),
            bias: Default::default(),
        }),
        multisample: Default::default(),
        fragment: None,
        multiview_mask: None,
        cache: None,
    })
}
