//! The sections that wings are drawn with.

/// The middle line of NACA's 64A810 by the share of the chord, both in percent.
const MIDDLE_LINE: [(f64, f64); 13] = [
    (0.0, 0.0),
    (0.5, 0.23),
    (2.5, 0.84),
    (5.0, 1.44),
    (10.0, 2.4),
    (20.0, 3.74),
    (30.0, 4.6),
    (40.0, 5.12),
    (50.0, 5.32),
    (60.0, 5.2),
    (70.0, 4.74),
    (80.0, 3.77),
    (100.0, 0.0),
];

/// How high that line is over the chord, at a share of it, both over the chord.
pub fn middle_line(along: f64) -> f64 {
    let at = along * 100.0;
    let next = MIDDLE_LINE.partition_point(|(place, _)| *place < at).clamp(1, MIDDLE_LINE.len() - 1);
    let ((from, low), (to, high)) = (MIDDLE_LINE[next - 1], MIDDLE_LINE[next]);

    (low + (high - low) * (at - from) / (to - from)) / 100.0
}
