import type { Flight, MoistAir, SceneBackdrop } from "@aeronautic/core";
import type { Object3D } from "three";
import type { ContrailFormation, PlumeFormation } from "./plume";
import type {
  ContrailAir,
  ContrailAirframe,
  ContrailFlight,
  ContrailFuel,
  ContrailFuelName,
  ContrailLook,
  ContrailQuality,
  ContrailQualityName,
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
 * How one aircraft's contrails are set up. Every group over its defaults.
 */
export type ContrailsOptions = {
  airframe?: Partial<ContrailAirframe>;
  flight?: Partial<ContrailFlight>;
  air?: Partial<ContrailAir>;
  look?: Partial<ContrailLook>;

  /** What it burns: a name, or the fuel's numbers. Kerosene by default */
  fuel?: ContrailFuelName | ContrailFuel;

  /** What it follows: the aircraft's model, or any node of it */
  object?: Object3D | null;

  frame?: ContrailsFrame;

  /** How many seconds of trail to draw. A minute by default */
  lengthSeconds?: number;

  /** How finely: a preset's name, or the fields. `high` by default */
  quality?: ContrailQualityName | Partial<ContrailQuality>;

  /**
   * The opaque scene drawn in a pass of its own, as core's `createVolumePass`
   * sets up: put `mesh` in `pass.scene` and give `pass.backdrop` here
   */
  backdrop?: SceneBackdrop;

  /**
   * A shared flight to read the airspeed, the angles, the load factor, the
   * throttle, the altitude and the day from, every frame. What it gives wins over `flight`
   * and `air`
   */
  source?: Flight | null;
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
