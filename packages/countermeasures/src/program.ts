// A dispenser program: what one press of the button lets go
// See docs/design/countermeasures.md

/** What a cartridge holds */
export type Payload = "flare" | "chaff";

/**
 * A dispenser program.
 */
export type Program = {
  /** Flares in each burst */
  burst: number;

  /** Between the flares of a burst, seconds */
  burstIntervalSeconds: number;

  /** Bursts in the salvo */
  salvo: number;

  /** Between the starts of two bursts, seconds */
  salvoIntervalSeconds: number;

  /** Whether the dispensers take turns, or each flare leaves from the first */
  alternate: boolean;

  /** What it throws: flares, or chaff */
  payload: Payload;
};

/**
 * Two flares a quarter of a second apart, four times a second apart: a
 * self-protection program's shape.
 * @returns A fresh program
 * @example
 * ```tsx
 * import { Countermeasures } from "@aeronautic/countermeasures";
 * import { defaultProgram } from "@aeronautic/countermeasures/physics";
 *
 * const countermeasures = new Countermeasures();
 *
 * countermeasures.fire({ ...defaultProgram(), burst: 4 });
 * ```
 */
export const defaultProgram = (): Program => ({
  burst: 2,
  burstIntervalSeconds: 0.25,
  salvo: 4,
  salvoIntervalSeconds: 1,
  alternate: true,
  payload: "flare",
});

/**
 * One flare of a program: when, and from which dispenser.
 */
export type Release = {
  /** Seconds after the program starts */
  timeSeconds: number;

  /** Which dispenser, by index */
  dispenser: number;

  /** What leaves */
  payload: Payload;
};

/**
 * Every flare a program lets go, in order.
 * @param program The program
 * @param dispensers How many dispensers there are
 * @param first Which one fires first
 * @returns The releases, earliest first
 * @example
 * ```tsx
 * import {
 *   defaultProgram,
 *   programReleases,
 * } from "@aeronautic/countermeasures/physics";
 *
 * const result = programReleases(defaultProgram(), 2);
 *
 * console.log(result);
 * ```
 */
export const programReleases = (
  program: Program,
  dispensers: number,
  first = 0,
): Release[] => {
  const releases: Release[] = [];
  const count = Math.max(dispensers, 1);
  const burst = Math.max(Math.floor(program.burst), 0);
  const salvo = Math.max(Math.floor(program.salvo), 0);

  for (let round = 0; round < salvo; round++) {
    for (let flare = 0; flare < burst; flare++) {
      const index = releases.length;

      releases.push({
        timeSeconds:
          round * Math.max(program.salvoIntervalSeconds, 0) +
          flare * Math.max(program.burstIntervalSeconds, 0),
        dispenser: program.alternate ? (first + index) % count : first % count,
        payload: program.payload ?? "flare",
      });
    }
  }

  return releases.sort(
    (first, second) => first.timeSeconds - second.timeSeconds,
  );
};
