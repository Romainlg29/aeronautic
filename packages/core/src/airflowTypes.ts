/** What the wind makes noise on, and how large it is. */
export type AirflowShape =
  /** A wing, a tailplane or fins. They lean 0 lying, and π/2 upright */
  | {
      kind: "surface";
      areaSquareMeters: number;

      /** From its leading edge to its trailing edge, in the mean */
      chordMeters: number;
      leanRadians: number;
    }
  /** The trailing edge's flaps, and how far they go down */
  | {
      kind: "flaps";
      areaSquareMeters: number;
      chordMeters: number;
      throwRadians: number;
    }
  /** The wheels of one leg */
  | { kind: "wheels"; count: number; diameterMeters: number }
  /** How much of a leg is out in the wind, and the diameter of its wheels */
  | { kind: "leg"; lengthMeters: number; wheelMeters: number }
  /** A hole in the skin: along the wind, across it and into the aircraft */
  | {
      kind: "opening";
      lengthMeters: number;
      widthMeters: number;
      depthMeters: number;
    };

/**
 * One thing that the wind makes noise on. `readFlightData` of
 * `@aeronautic/flight-model` reads them from a captured aircraft.
 */
export type AirflowPart = AirflowShape & {
  /**
   * What it comes with: `"gear"`, or a name of `open`, as an open bay's. Without
   * it, it is always there
   */
  with?: string;
};
