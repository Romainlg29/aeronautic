import type { AirflowPart } from "@aeronautic/core";

/**
 * A light fighter with its gear, and no bay.
 * @internal
 */
export const FIGHTER_AIRFLOW: readonly AirflowPart[] = [
  { kind: "surface", areaSquareMeters: 28, chordMeters: 3.3, leanRadians: 0 },
  { kind: "surface", areaSquareMeters: 6, chordMeters: 1.8, leanRadians: 0 },
  {
    kind: "surface",
    areaSquareMeters: 5,
    chordMeters: 2.3,
    leanRadians: Math.PI / 2,
  },
  {
    kind: "flaps",
    areaSquareMeters: 2.9,
    chordMeters: 0.65,
    throwRadians: 0.35,
  },
  { kind: "wheels", count: 2, diameterMeters: 0.65, with: "gear" },
  { kind: "leg", lengthMeters: 2.6, wheelMeters: 0.65, with: "gear" },
  { kind: "wheels", count: 1, diameterMeters: 0.46, with: "gear" },
  { kind: "leg", lengthMeters: 1.2, wheelMeters: 0.46, with: "gear" },
];
