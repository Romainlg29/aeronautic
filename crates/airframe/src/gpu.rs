use crate::Error;

/// A GPU without a window. Set `WGPU_ADAPTER_NAME` to a part of a name to choose one,
/// and `WGPU_BACKEND` to `vulkan`, `metal` or `dx12`.
pub struct Gpu {
    pub device: wgpu::Device,
    pub queue: wgpu::Queue,
    /// Its name and backend, to show
    pub name: String,
    /// Whether it is a program on the CPU, tens to hundreds of times slower
    pub is_software: bool,
}

impl Gpu {
    /// Opens the fastest GPU with all the memory that it allows.
    pub fn open() -> Result<Self, Error> {
        pollster::block_on(Self::open_adapter())
    }

    async fn open_adapter() -> Result<Self, Error> {
        let instance = wgpu::Instance::new(wgpu::InstanceDescriptor::new_without_display_handle_from_env());
        let adapter = match wgpu::util::initialize_adapter_from_env(&instance, None).await {
            Ok(adapter) => adapter,
            Err(_) => instance
                .request_adapter(&wgpu::RequestAdapterOptions {
                    power_preference: wgpu::PowerPreference::HighPerformance,
                    ..Default::default()
                })
                .await
                .map_err(|error| {
                    Error::new(format!(
                        "no GPU: {error}. Without one, install a software Vulkan (on Debian, mesa-vulkan-drivers)"
                    ))
                })?,
        };
        let info = adapter.get_info();
        let (device, queue) = adapter
            .request_device(&wgpu::DeviceDescriptor {
                label: Some("aeronautic capture"),
                required_limits: adapter.limits(),
                ..Default::default()
            })
            .await
            .map_err(|error| Error::new(format!("{}: {error}", info.name)))?;

        Ok(Self {
            device,
            queue,
            name: format!("{} ({})", info.name, info.backend),
            is_software: info.device_type == wgpu::DeviceType::Cpu,
        })
    }
}
