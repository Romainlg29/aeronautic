import type { Flight, SceneBackdrop } from "@aeronautic/core";
import type { Chaff, ChaffName } from "./chaff";
import type { Flare, FlareName } from "./flare";
import type { Program } from "./program";
import type {
  CountermeasuresAir,
  CountermeasuresAirframe,
  CountermeasuresFlight,
  CountermeasuresLook,
  CountermeasuresQuality,
  CountermeasuresQualityName,
} from "./types";

/**
 * Where the aircraft's frame sits on the group, and which way it faces.
 */
export type CountermeasuresFrame = {
  /** Which way the aircraft flies, in the group's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * How one aircraft's countermeasures are set up. Every group over its
 * defaults.
 */
export type CountermeasuresOptions = {
  /** Where the dispensers are */
  airframe?: Partial<CountermeasuresAirframe>;

  /** The flare: a make's name, or the fields over the MJU-7's */
  flare?: FlareName | Partial<Flare>;

  /** The chaff: a payload's name, or the fields over the RR-178's */
  chaff?: ChaffName | Partial<Chaff>;

  /** What `fire()` lets go */
  program?: Partial<Program>;

  flight?: Partial<CountermeasuresFlight>;
  air?: Partial<CountermeasuresAir>;
  look?: Partial<CountermeasuresLook>;
  frame?: CountermeasuresFrame;

  /** How many are drawn and light the scene: a preset's name, or the fields */
  quality?: CountermeasuresQualityName | Partial<CountermeasuresQuality>;

  /**
   * A shared flight to read the airspeed, the angles, the altitude and the
   * air's density from, every frame. What it gives wins over `flight` and
   * `air`
   */
  source?: Flight | null;

  /**
   * The opaque scene, when drawn in core's `createVolumePass`: put `glare`,
   * `trail`, `smoke` and `clouds` in `pass.scene` and give
   * `pass.backdrop` here. Its depth hides them behind the airframe, as the
   * depth test does in the scene itself
   */
  backdrop?: SceneBackdrop;
};
