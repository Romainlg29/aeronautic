import type { VisualSurroundings } from "@aeronautic/signatures";

const UP = { x: 0, y: 1, z: 0 };

/** On the fighter's left, a little ahead. */
const TO_SUN = { x: -1, y: 1, z: -0.4 };

type Daylight = {
  label: string;
  surroundings: VisualSurroundings & { skyNits: number; groundNits: number };
};

/** What light the fighter is seen in: the sun's in lux, the rest in cd/m². */
export const DAYLIGHTS = {
  clear: {
    label: "Clear day",
    surroundings: {
      toSun: TO_SUN,
      up: UP,
      sunLux: 100_000,
      skyNits: 5000,
      groundNits: 3000,
    },
  },
  overcast: {
    label: "Overcast",
    surroundings: {
      toSun: TO_SUN,
      up: UP,
      sunLux: 0,
      skyNits: 3000,
      groundNits: 500,
    },
  },
  dusk: {
    label: "Dusk",
    surroundings: {
      toSun: TO_SUN,
      up: UP,
      sunLux: 0,
      skyNits: 0.1,
      groundNits: 0.01,
    },
  },
} satisfies Record<string, Daylight>;

export type DaylightName = keyof typeof DAYLIGHTS;
