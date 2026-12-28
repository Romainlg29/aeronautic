import type { Placed } from "@aeronautic/flight-model";

type RunwayStart = { label: string; throttle: number; place: Placed };

/** At one end of the runway, or coming in to it. It runs along Z. */
export const RUNWAY_STARTS = {
  runway: {
    label: "On the runway",
    throttle: 0,
    place: { position: [0, 0, 2800], isOnGround: true },
  },
  approach: {
    label: "Coming in to land",
    throttle: 0.25,
    place: {
      position: [0, 110, 4200],
      airspeedMetersPerSecond: 82,
      throttle: 0.25,
    },
  },
} satisfies Record<"runway" | "approach", RunwayStart>;

export type RunwayStartName = keyof typeof RUNWAY_STARTS;
