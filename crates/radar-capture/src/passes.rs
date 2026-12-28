//! The GPU's programs, and what each reads.
use aeronautic_airframe::Gpu;
use bytemuck::{Pod, Zeroable};
use glam::Vec3;
use wgpu::{BindGroupLayoutEntry, BindingType, BufferBindingType, BufferSize, ShaderStages};

const COMMON: &str = include_str!("../shaders/common.wgsl");

/// As `View` in `common.wgsl`.
#[derive(Clone, Copy, Debug, Pod, Zeroable)]
#[repr(C)]
pub struct GpuView {
    pub toward: Vec3,
    pub invocations: u32,
    pub horizontal: Vec3,
    pub steps: u32,
    pub vertical: Vec3,
    pub looks: u32,
    pub right: Vec3,
    pub columns: u32,
    pub down: Vec3,
    pub bounces: u32,
    pub corner: Vec3,
    pub half: u32,
    pub first: u32,
    pub count: u32,
    pub seed: u32,
    pub spare: u32,
}

pub struct Passes {
    pub facets: wgpu::ComputePipeline,
    pub edges: wgpu::ComputePipeline,
    pub bounces: wgpu::ComputePipeline,
    pub totals: wgpu::ComputePipeline,
    /// The last binding, what a pass is about, is only read
    pub reading: wgpu::BindGroupLayout,
    /// The last binding is written
    pub writing: wgpu::BindGroupLayout,
}

impl Passes {
    pub fn new(gpu: &Gpu) -> Self {
        let reading = layout(&gpu.device, true);
        let writing = layout(&gpu.device, false);
        let pipeline = |label, source: &str, layout| pipeline(&gpu.device, label, source, layout);

        Self {
            facets: pipeline("facets", include_str!("../shaders/facets.wgsl"), &reading),
            edges: pipeline("edges", include_str!("../shaders/edges.wgsl"), &reading),
            bounces: pipeline("bounces", include_str!("../shaders/bounces.wgsl"), &reading),
            totals: pipeline("totals", include_str!("../shaders/totals.wgsl"), &writing),
            reading,
            writing,
        }
    }
}

fn layout(device: &wgpu::Device, is_last_read: bool) -> wgpu::BindGroupLayout {
    let entry = |binding, ty, size| BindGroupLayoutEntry {
        binding,
        visibility: ShaderStages::COMPUTE,
        ty: BindingType::Buffer { ty, has_dynamic_offset: binding == 0, min_binding_size: size },
        count: None,
    };
    let storage = |binding, read_only| entry(binding, BufferBindingType::Storage { read_only }, None);

    device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
        label: None,
        entries: &[
            entry(0, BufferBindingType::Uniform, BufferSize::new(size_of::<GpuView>() as u64)),
            storage(1, true),
            storage(2, true),
            storage(3, true),
            storage(4, false),
            storage(5, is_last_read),
        ],
    })
}

fn pipeline(
    device: &wgpu::Device,
    label: &str,
    source: &str,
    layout: &wgpu::BindGroupLayout,
) -> wgpu::ComputePipeline {
    let module = device.create_shader_module(wgpu::ShaderModuleDescriptor {
        label: Some(label),
        source: wgpu::ShaderSource::Wgsl(format!("{COMMON}\n{source}").into()),
    });
    let layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
        label: Some(label),
        bind_group_layouts: &[Some(layout)],
        immediate_size: 0,
    });

    device.create_compute_pipeline(&wgpu::ComputePipelineDescriptor {
        label: Some(label),
        layout: Some(&layout),
        module: &module,
        entry_point: Some("main"),
        compilation_options: Default::default(),
        cache: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use wgpu::naga;

    /// Says where a mistake is, which a device does not.
    #[test]
    fn shaders_are_valid() {
        for source in [
            include_str!("../shaders/facets.wgsl"),
            include_str!("../shaders/edges.wgsl"),
            include_str!("../shaders/bounces.wgsl"),
            include_str!("../shaders/totals.wgsl"),
        ] {
            let source = format!("{COMMON}\n{source}");
            let module = naga::front::wgsl::parse_str(&source)
                .unwrap_or_else(|error| panic!("{}", error.emit_to_string(&source)));

            naga::valid::Validator::new(Default::default(), naga::valid::Capabilities::empty())
                .validate(&module)
                .unwrap_or_else(|error| panic!("{}", error.emit_to_string(&source)));
        }
    }
}
