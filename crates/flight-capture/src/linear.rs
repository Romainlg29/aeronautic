//! Many equations with as many unknowns.

/// A square matrix, row after row, taken apart by Gauss's elimination so that it can be
/// solved for one right side after another.
pub struct Factored {
    size: usize,
    values: Vec<f64>,
    /// Which row went where
    order: Vec<usize>,
}

impl Factored {
    /// # Panics
    ///
    /// If no single answer exists: two unknowns do the same.
    pub fn new(size: usize, mut values: Vec<f64>) -> Self {
        let mut order: Vec<usize> = (0..size).collect();

        for step in 0..size {
            let pivot = (step..size)
                .max_by(|&one, &two| {
                    values[one * size + step].abs().total_cmp(&values[two * size + step].abs())
                })
                .unwrap_or(step);

            assert!(values[pivot * size + step].abs() > 1e-12, "the lattice has two panels in one place");

            if pivot != step {
                order.swap(pivot, step);

                for column in 0..size {
                    values.swap(pivot * size + column, step * size + column);
                }
            }

            let (above, below) = values.split_at_mut((step + 1) * size);
            let pivot_row = &above[step * size..];

            for row in below.chunks_exact_mut(size) {
                let share = row[step] / pivot_row[step];

                row[step] = share;

                for column in step + 1..size {
                    row[column] -= share * pivot_row[column];
                }
            }
        }

        Self { size, values, order }
    }

    pub fn solve(&self, right: &[f64]) -> Vec<f64> {
        let size = self.size;
        let mut answer: Vec<f64> = self.order.iter().map(|&row| right[row]).collect();

        for row in 0..size {
            let known: f64 = (0..row).map(|column| self.values[row * size + column] * answer[column]).sum();

            answer[row] -= known;
        }

        for row in (0..size).rev() {
            let known: f64 =
                (row + 1..size).map(|column| self.values[row * size + column] * answer[column]).sum();

            answer[row] = (answer[row] - known) / self.values[row * size + row];
        }

        answer
    }
}

/// The straight line nearest to some points: its value at zero, and its slope.
pub fn fit_line(points: &[(f64, f64)]) -> (f64, f64) {
    let count = points.len().max(1) as f64;
    let mean_x = points.iter().map(|point| point.0).sum::<f64>() / count;
    let mean_y = points.iter().map(|point| point.1).sum::<f64>() / count;
    let spread: f64 = points.iter().map(|point| (point.0 - mean_x).powi(2)).sum();
    let shared: f64 = points.iter().map(|point| (point.0 - mean_x) * (point.1 - mean_y)).sum();
    let slope = if spread > 0.0 { shared / spread } else { 0.0 };

    (mean_y - slope * mean_x, slope)
}

/// The middle one of some numbers, or zero for none.
pub fn median(mut values: Vec<f64>) -> f64 {
    values.sort_by(f64::total_cmp);

    values.get(values.len() / 2).copied().unwrap_or(0.0)
}

/// 0 at one edge, 1 at the other, and smooth between.
pub fn smooth_step(low: f64, high: f64, value: f64) -> f64 {
    let share = ((value - low) / (high - low)).clamp(0.0, 1.0);

    share * share * (3.0 - 2.0 * share)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solves_what_needs_its_rows_swapped() {
        let factored = Factored::new(3, vec![0.0, 2.0, 1.0, 1.0, -1.0, 0.0, 3.0, 0.0, -2.0]);
        let answer = factored.solve(&[7.0, -1.0, -3.0]);

        for (got, wanted) in answer.iter().zip([1.0, 2.0, 3.0]) {
            assert!((got - wanted).abs() < 1e-12, "{answer:?}");
        }
    }
}
