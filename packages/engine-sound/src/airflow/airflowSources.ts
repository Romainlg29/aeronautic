import type { AirflowPart } from "@aeronautic/core";

// What the wind makes noise on, with all that does not change in flight worked
// out. The constants are Fink's and CR-2714's: docs/design/engine-sound.md,
// "The wind on the airframe"

/** What an airflow is heard as, in the order of `AirflowNoise`'s levels. */
export const AIRFLOW_VOICES = [
  "edge",
  "flaps",
  "wheels",
  "leg",
  "opening",
  "howl",
] as const;

/** One of `AIRFLOW_VOICES`. */
export type AirflowVoiceName = (typeof AIRFLOW_VOICES)[number];

/** Parts of one kind that come and go together, as the wind sounds on them. */
export type AirflowSource = {
  voice: AirflowVoiceName;

  /** Where that is in `AIRFLOW_VOICES` */
  place: number;

  /** `"flaps"`, `"gear"` or what else it comes with, or "" if always there */
  with: string;

  /** How much of it is out or open, 0 to 1 */
  amount: number;

  /** How strong it is, and the pitch it has for each metre a second */
  strength: number;
  hertzPerSpeed: number;

  /** How it leans, or how far it goes down */
  turnRadians: number;
};

/** A boundary layer's thickness, over the chord, but for its Reynolds number */
const LAYER = 0.37;

/** A trailing edge's, on most aircraft and on one as clean as a glider */
const EDGE = 4.464e-5 * LAYER;
const CLEAN_EDGE = 7.075e-6 * LAYER;

const FLAPS = 2.787e-4;
const WHEELS = 4.349e-4;
const LEG = 2.753e-4;

/** A bogie's wheels stand in each other's wake */
const BOGIE_WHEELS = 3.414e-4;

/** The rear edge of a hole, of its shear layer's 0.2 of the length */
const OPENING = 6.9e-4 * 0.2;
const HOWL = 2.15e-5;

/** A shallower hole than the first does not howl as much, or not at all */
const HOWLING = { deep: 8, shallow: 14 };

// Where each loop is set to peak, as a Strouhal number: with it, its third
// octaves are nearest to the formula's
const PITCHES = {
  edge: 0.098 / LAYER,
  flaps: 3.3,
  wheels: 3.34,
  bogieWheels: 3,
  leg: 1.17,
  opening: 1.02,
  howl: 0.25,
};

/** How it sounds alone: voice, strength, pitch and turn. */
type Alone = [AirflowVoiceName, number, number, number];

const howlShare = (lengthMeters: number, depthMeters: number): number => {
  const { deep, shallow } = HOWLING;
  const share = (shallow - lengthMeters / depthMeters) / (shallow - deep);

  return Math.min(Math.max(share, 0), 1);
};

/** How a part sounds alone, once for each voice it is heard as. */
const soundsOf = (part: AirflowPart, isClean: boolean): Alone[] => {
  switch (part.kind) {
    case "surface": {
      const { areaSquareMeters: area, chordMeters: chord } = part;
      const strength = (isClean ? CLEAN_EDGE : EDGE) * area * chord ** -0.2;

      return [
        ["edge", strength, PITCHES.edge * chord ** -0.8, part.leanRadians],
      ];
    }
    case "flaps": {
      const { areaSquareMeters: area, chordMeters: chord } = part;

      return [
        ["flaps", FLAPS * area, PITCHES.flaps / chord, part.throwRadians],
      ];
    }
    case "wheels": {
      const { count, diameterMeters: wide } = part;
      const isBogie = count > 2;
      const strength = (isBogie ? BOGIE_WHEELS : WHEELS) * count * wide * wide;
      const pitch = isBogie ? PITCHES.bogieWheels : PITCHES.wheels;

      return [["wheels", strength, pitch / wide, 0]];
    }
    case "leg": {
      const { lengthMeters: long, wheelMeters: wide } = part;

      return [["leg", LEG * wide * long, PITCHES.leg / wide, 0]];
    }
    case "opening": {
      const { lengthMeters: long, widthMeters: wide } = part;
      const rush: Alone = [
        "opening",
        OPENING * long * wide,
        PITCHES.opening / long,
        0,
      ];
      const howl = HOWL * wide * wide * howlShare(long, part.depthMeters);

      // A gear's well is too cluttered to
      if (part.with === "gear" || howl === 0) return [rush];

      return [rush, ["howl", howl, PITCHES.howl / long, 0]];
    }
  }
};

/**
 * Work out once what does not change in flight. Parts of one kind that come
 * together become one, at their mean pitch, so ten wheels cost what one does.
 * @param parts What the wind makes noise on
 * @param isClean Whether its wing is as clean as a glider's, 8 dB fainter
 * @returns What `airflowNoise` takes, all of it out and open
 * @example
 * ```tsx
 * import { airflowSources } from "@aeronautic/engine-sound/physics";
 *
 * const [wheels] = airflowSources([
 *   { kind: "wheels", count: 4, diameterMeters: 1.1, with: "gear" },
 * ]);
 *
 * wheels.amount = 0.5; // half down
 * ```
 */
export const airflowSources = (
  parts: readonly AirflowPart[],
  isClean = false,
): AirflowSource[] => {
  const known = new Map<string, AirflowSource>();

  for (const part of parts) {
    const comesWith = part.with ?? (part.kind === "flaps" ? "flaps" : "");

    for (const [voice, strength, hertz, turn] of soundsOf(part, isClean)) {
      const key = [voice, comesWith, turn].join("|");
      const source = known.get(key);

      if (!source) {
        known.set(key, {
          voice,
          place: AIRFLOW_VOICES.indexOf(voice),
          with: comesWith,
          amount: 1,
          strength,
          hertzPerSpeed: hertz,
          turnRadians: turn,
        });
        continue;
      }

      const total = source.strength + strength;

      source.hertzPerSpeed =
        (source.strength * source.hertzPerSpeed + strength * hertz) / total;
      source.strength = total;
    }
  }

  return [...known.values()];
};
