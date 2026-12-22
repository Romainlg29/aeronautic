import type { Flight, MoistAir, SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import type { ContrailFormation, PlumeFormation } from "./plume";
import {
  defaultContrailAir,
  defaultContrailAirframe,
  defaultContrailFlight,
  defaultContrailLook,
  type ContrailAir,
  type ContrailAirframe,
  type ContrailEngine,
  type ContrailFlight,
  type ContrailFuel,
  type ContrailFuelName,
  type ContrailLook,
  type ContrailQuality,
  type ContrailQualityName,
} from "./types";
import type { Wake } from "./wake";

/**
 * Where the airframe's frame sits on the object it follows.
 */
export type ContrailsFrame = {
  /** Its origin, in the object's frame */
  position?: readonly [number, number, number];

  /** Which way the aircraft flies, in the object's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];
};

/**
 * What can change as the aircraft flies: its numbers, its speed, its day, the
 * light on the trails. Each one left out is at its default.
 */
export type ContrailsSettings = Partial<
  Omit<ContrailAirframe, "engines"> &
    ContrailFlight &
    ContrailAir &
    ContrailLook
> & {
  /** What it burns: a name, or the fuel's numbers. Kerosene by default */
  fuel?: ContrailFuelName | ContrailFuel;

  /** How many seconds of trail to draw. A minute by default */
  lengthSeconds?: number;

  /** How fast its clock runs. 1 by default, real time */
  timeScale?: number;
};

/**
 * How one aircraft's contrails are set up: its settings, and what they hang on.
 */
export type ContrailsOptions = ContrailsSettings & {
  /** Where its engines' exhausts leave. By default a twin fighter's two */
  engines?: readonly ContrailEngine[];

  /** What it follows: the aircraft's model, or any node of it */
  object?: Object3D | null;

  frame?: ContrailsFrame;

  /** How finely: a preset's name, or the fields. `high` by default */
  quality?: ContrailQualityName | Partial<ContrailQuality>;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;

  /**
   * The flight to read the airspeed, the angles, the load factor, the
   * throttle, the altitude and the day from, every frame. What it gives wins
   * over the settings
   */
  flight?: Flight | null;
};

/**
 * Every setting at its default.
 * @returns A new object
 * @example
 * ```tsx
 * import { defaultContrailsSettings } from "@aeronautic/contrails";
 *
 * console.log(defaultContrailsSettings().lengthSeconds); // 60
 * ```
 */
export const defaultContrailsSettings = (): Required<ContrailsSettings> => {
  const { engines: _engines, ...airframe } = defaultContrailAirframe();

  return {
    ...airframe,
    ...defaultContrailFlight(),
    ...defaultContrailAir(),
    ...defaultContrailLook(),
    fuel: "kerosene",

    // A persistent contrail lasts hours; past a minute it is a cirrus, and
    // wider than a scene's far plane cares for
    lengthSeconds: 60,
    timeScale: 1,
  };
};

/**
 * Everything the trails are drawn from.
 */
export type ContrailsState = {
  /** The air at the aircraft */
  air: MoistAir;

  /** Its humidity over ice: above one, a contrail persists */
  iceHumidity: number;

  /** The Schmidt–Appleman criterion, for this day and these engines */
  criterion: ContrailFormation;

  /** Where along the plume droplets form and freeze */
  formation: PlumeFormation;

  /** How much of the fuel's heat pushes the aircraft */
  efficiency: number;

  /** How much of the burner is lit, as the afterburner's: 0 dry to 1 */
  reheat: number;

  /** The engines' thrust, all of them, newtons */
  thrustNewtons: number;

  /** Fuel burnt per metre, each engine, kilograms */
  fuelPerMeterKilograms: number;

  /** The wake the exhaust is carried in */
  wake: Wake;

  /** Whether any trail is drawn: the exhaust condenses somewhere */
  visible: boolean;

  /** Whether it outlives the plume's mixing: the air is supersaturated over ice */
  persistent: boolean;
};
