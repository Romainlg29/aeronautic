import type { Placed } from "@aeronautic/flight-model";

type Start = { label: string; throttle: number; place: Placed };

/** Where the fighter can be put in the air. */
export const STARTS = {
  fast: {
    label: "Low and fast",
    throttle: 0.8,
    place: {
      position: [0, 1500, 0],
      airspeedMetersPerSecond: 220,
      throttle: 0.8,
    },
  },
  slow: {
    label: "Slow, nose high",
    throttle: 1.1,
    place: {
      position: [0, 1500, 0],
      airspeedMetersPerSecond: 70,
      pitchDegrees: 15,
      throttle: 1.1,
    },
  },
  supersonic: {
    label: "Mach 1.6",
    throttle: 1.1,
    place: {
      position: [0, 11_000, 0],
      airspeedMetersPerSecond: 472,
      throttle: 1.1,
    },
  },
} satisfies Record<"fast" | "slow" | "supersonic", Start>;

export type StartName = keyof typeof STARTS;
