//! An aircraft seen straight on from above or from the side: the nearest and the
//! furthest of it at every pixel. Drawn on the CPU, as it takes milliseconds and has to
//! come out the same on every machine.
use glam::DVec3;

pub type Triangle = [DVec3; 3];

/// Pixels along the longest side of the aircraft: some 1.5 cm each on a fighter.
pub const RESOLUTION: f64 = 1024.0;

/// Which two axes a view is laid out on. Its columns always run aft.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Side {
    /// Its rows run out along the right wing, and it looks down
    Above,
    /// Its rows run up, and it looks across
    Beside,
}

impl Side {
    /// A point as column, row and depth, metres.
    fn lay(self, point: DVec3) -> DVec3 {
        match self {
            Self::Above => DVec3::new(point.z, point.x, point.y),
            Self::Beside => DVec3::new(point.z, point.y, point.x),
        }
    }
}

/// What a view covers, so that several can share their pixels.
#[derive(Clone, Copy, Debug)]
pub struct Frame {
    pub side: Side,
    pub columns: usize,
    pub rows: usize,
    /// Where the first pixel's corner is, aft and across
    pub origin: [f64; 2],
    pub cell_meters: f64,
}

impl Frame {
    /// The frame that holds all of an aircraft.
    pub fn round(side: Side, triangles: &[Triangle]) -> Self {
        let (mut low, mut high) = (DVec3::INFINITY, DVec3::NEG_INFINITY);

        for point in triangles.iter().flatten() {
            low = low.min(*point);
            high = high.max(*point);
        }

        let cell_meters = (high - low).max_element().max(1e-6) / RESOLUTION;
        let (low, high) = (side.lay(low), side.lay(high));
        // A pixel's margin round it, so that an edge on it is not lost
        let pixels = |from: f64, to: f64| ((to - from) / cell_meters).ceil() as usize + 2;

        Self {
            side,
            columns: pixels(low.x, high.x),
            rows: pixels(low.y, high.y),
            origin: [low.x - cell_meters, low.y - cell_meters],
            cell_meters,
        }
    }

    /// How far aft the middle of a column is.
    pub fn aft(&self, column: usize) -> f64 {
        self.origin[0] + (column as f64 + 0.5) * self.cell_meters
    }

    /// How far out or up the middle of a row is.
    pub fn across(&self, row: usize) -> f64 {
        self.origin[1] + (row as f64 + 0.5) * self.cell_meters
    }

    /// The pixel that holds a place, if any does.
    pub fn pixel(&self, aft: f64, across: f64) -> Option<usize> {
        let column = ((aft - self.origin[0]) / self.cell_meters).floor();
        let row = ((across - self.origin[1]) / self.cell_meters).floor();
        let is_inside = column >= 0.0 && row >= 0.0 && column < self.columns as f64 && row < self.rows as f64;

        is_inside.then(|| row as usize * self.columns + column as usize)
    }
}

#[derive(Clone, Debug)]
pub struct View {
    pub frame: Frame,
    /// Infinite and minus infinite where there is nothing
    pub near: Vec<f64>,
    pub far: Vec<f64>,
}

impl View {
    pub fn draw(frame: Frame, triangles: &[Triangle]) -> Self {
        let pixels = frame.columns * frame.rows;
        let mut view =
            Self { frame, near: vec![f64::INFINITY; pixels], far: vec![f64::NEG_INFINITY; pixels] };

        for triangle in triangles {
            let corners = triangle.map(|corner| view.on_view(corner));

            // One seen edge on covers no pixel's middle, so its sides are drawn too
            for index in 0..3 {
                view.draw_side(corners[index], corners[(index + 1) % 3]);
            }
            view.fill(corners);
        }

        view
    }

    pub fn is_hit(&self, pixel: usize) -> bool {
        self.far[pixel] >= self.near[pixel]
    }

    pub fn thickness(&self, pixel: usize) -> f64 {
        (self.far[pixel] - self.near[pixel]).max(0.0)
    }

    pub fn middle(&self, pixel: usize) -> f64 {
        (self.far[pixel] + self.near[pixel]) / 2.0
    }

    /// The area of everything that shows, square metres.
    pub fn silhouette(&self) -> f64 {
        let hit = (0..self.near.len()).filter(|&pixel| self.is_hit(pixel)).count();

        hit as f64 * self.frame.cell_meters * self.frame.cell_meters
    }

    fn on_view(&self, point: DVec3) -> DVec3 {
        let laid = self.frame.side.lay(point);

        DVec3::new(
            (laid.x - self.frame.origin[0]) / self.frame.cell_meters,
            (laid.y - self.frame.origin[1]) / self.frame.cell_meters,
            laid.z,
        )
    }

    fn write(&mut self, column: f64, row: f64, depth: f64) {
        let is_inside =
            column >= 0.0 && row >= 0.0 && column < self.frame.columns as f64 && row < self.frame.rows as f64;

        if is_inside {
            let pixel = row as usize * self.frame.columns + column as usize;

            self.near[pixel] = self.near[pixel].min(depth);
            self.far[pixel] = self.far[pixel].max(depth);
        }
    }

    fn draw_side(&mut self, start: DVec3, end: DVec3) {
        let along = end - start;
        let steps = (along.x.abs().max(along.y.abs()).ceil() * 2.0).max(1.0);

        for step in 0..=steps as usize {
            let at = start + along * (step as f64 / steps);

            self.write(at.x, at.y, at.z);
        }
    }

    fn fill(&mut self, [first, second, third]: [DVec3; 3]) {
        let area =
            |from: DVec3, to: DVec3, x: f64, y: f64| (from.x - x) * (to.y - y) - (from.y - y) * (to.x - x);
        let whole = area(second, third, first.x, first.y);

        if whole.abs() < 1e-12 {
            return;
        }

        let low = first.min(second).min(third).floor().max(DVec3::ZERO);
        let high = first.max(second).max(third).ceil();

        for row in low.y as usize..=high.y as usize {
            for column in low.x as usize..=high.x as usize {
                let (x, y) = (column as f64 + 0.5, row as f64 + 0.5);
                let of_first = area(second, third, x, y) / whole;
                let of_second = area(third, first, x, y) / whole;
                let of_third = 1.0 - of_first - of_second;

                if of_first >= 0.0 && of_second >= 0.0 && of_third >= 0.0 {
                    self.write(x, y, of_first * first.z + of_second * second.z + of_third * third.z);
                }
            }
        }
    }
}
