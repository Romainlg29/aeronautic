/// Why a model could not be captured.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Error {
    NothingToCapture,
    NoWing,
    Resolution { resolution: u32, most: u32 },
    TooManyTriangles { most: u64 },
    Gpu(String),
}

impl std::fmt::Display for Error {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::NothingToCapture => write!(
                formatter,
                "nothing to capture: check that the model has triangles and that the filters keep them"
            ),
            Self::NoWing => write!(
                formatter,
                "no wing in the capture: check that --forward and --up match the model, and that \
                 the filters keep its wings"
            ),
            Self::Resolution { resolution, most } => {
                write!(formatter, "a resolution of {resolution}: this GPU takes 2 to {most}")
            }
            Self::TooManyTriangles { most } => write!(
                formatter,
                "too many triangles for this GPU, which takes {most}: capture a coarser level of detail"
            ),
            Self::Gpu(reason) => write!(formatter, "the GPU failed: {reason}"),
        }
    }
}

impl std::error::Error for Error {}
