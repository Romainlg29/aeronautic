import type { Placed } from "@aeronautic/flight-model";

type Start = { label: string; throttle: number; place: Placed };

/** Where the fighter starts, in metres round the harbour's middle. */
export const YOKOHAMA_STARTS = {
  /** The low sun behind, Minato Mirai's towers and the bay ahead */
  city: {
    label: "Over the city",
    throttle: 0.9,
    place: {
      position: [-5000, 700, 1500],
      headingDegrees: 63,
      airspeedMetersPerSecond: 200,
    },
  },

  /** Out in the bay, over open water: the frame's sea is 9 m lower there */
  bay: {
    label: "Low over the bay",
    throttle: 0.45,
    place: {
      position: [8900, 8, 6200],
      headingDegrees: 200,
      airspeedMetersPerSecond: 220,
    },
  },
} satisfies Record<"city" | "bay", Start>;

export type YokohamaStart = keyof typeof YOKOHAMA_STARTS;
