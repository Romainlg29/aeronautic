/**
 * Half a planform, as [span, aft] points round its outline, root first. The
 * model flies -Z, so aft is +Z.
 */
export type Planform = [span: number, aft: number][];

/** An aircraft in a few numbers: its surfaces' outlines and its body. */
export type Design = {
  label: string;
  wing: Planform;
  thicknessMeters: number;
  tail?: Planform;
  canard?: Planform;
  fin?: Planform;
  body: { nose: number; length: number; radius: number };
};

// 72 degrees to the crank, 50 beyond it
const doubleDelta: Design = {
  label: "Double delta",
  wing: [
    [0, -7.5],
    [2.2, -0.7],
    [5.2, 2.9],
    [5.2, 4],
    [0, 4],
  ],
  thicknessMeters: 0.22,
  fin: [
    [0, 1],
    [3, 3.9],
    [3, 4.6],
    [0, 4.8],
  ],
  body: { nose: -10, length: 15, radius: 0.8 },
};

// A 53 degree delta, and an all-moving canard well ahead of it
const canardDelta: Design = {
  label: "Canard delta",
  wing: [
    [0, -3],
    [5.4, 4.2],
    [5.4, 4.9],
    [0, 4.9],
  ],
  thicknessMeters: 0.22,
  canard: [
    [0, -6.4],
    [2.6, -4.6],
    [2.6, -4],
    [0, -4.3],
  ],
  fin: [
    [0, 1.5],
    [3, 4.2],
    [3, 4.9],
    [0, 5],
  ],
  body: { nose: -10.5, length: 15.5, radius: 0.8 },
};

// 32 degrees, an aspect ratio of about 6
const swept: Design = {
  label: "Swept wing, with a tail",
  wing: [
    [0, -2.6],
    [8, 2.4],
    [8, 3.7],
    [0, 2.1],
  ],
  thicknessMeters: 0.3,
  tail: [
    [0, 6.2],
    [3, 8],
    [3, 8.7],
    [0, 8.4],
  ],
  fin: [
    [0, 6],
    [2.8, 8.2],
    [2.8, 8.9],
    [0, 8.6],
  ],
  body: { nose: -9, length: 18.5, radius: 1 },
};

const straight: Design = {
  label: "Straight wing trainer",
  wing: [
    [0, -1.2],
    [5.5, -0.8],
    [5.5, 0.6],
    [0, 1.3],
  ],
  thicknessMeters: 0.24,
  tail: [
    [0, 4.4],
    [2.2, 4.8],
    [2.2, 5.5],
    [0, 5.6],
  ],
  fin: [
    [0, 4.2],
    [1.8, 5.2],
    [1.8, 5.7],
    [0, 5.7],
  ],
  body: { nose: -5, length: 11, radius: 0.65 },
};

export const DESIGNS = { doubleDelta, canardDelta, swept, straight };

export type DesignName = keyof typeof DESIGNS;
