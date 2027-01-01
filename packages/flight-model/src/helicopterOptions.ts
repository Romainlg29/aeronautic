import type { Object3D } from "three";
import type { WheelInput } from "./aircraftOptions";
import type { CollisionShape } from "./collision/readCollisionShape";
import type { HelicopterLimits, Vec3 } from "./types";

// A helicopter, as given
// See docs/design/flight-model.md, "A helicopter"

/** The blades of one of a helicopter's rotors, and how fast they turn. */
export type RotorInput = {
  /** Its hub: a node of the model, or a point in the model's frame, metres */
  at: Object3D | Vec3;

  /** From the hub to a blade's tip, metres */
  radiusMeters: number;

  /** How many blades */
  blades: number;

  /** How wide a blade is, metres */
  chordMeters: number;

  /** How fast it turns: a governor holds it there */
  rotorSpeedRadiansPerSecond: number;

  /** How much less a blade's tip is pitched than its root, radians */
  twistRadians?: number;

  /** What the lever, or the pedals, pitch all the blades between, radians */
  collectiveRadians?: readonly [least: number, most: number];
};

/** The main rotor: a tail rotor's, and what the stick does with it. */
export type MainRotorInput = RotorInput & {
  /** Which way it turns, seen from above. `left`, counterclockwise, by default */
  turns?: "left" | "right";

  /** How far the full stick tilts the disc, radians. 0.2 by default */
  cyclicRadians?: number;

  /**
   * How far out its blades hinge, over the radius: 0.05 by default. More holds
   * the body harder to the disc, 0 is a teetering rotor
   */
  hingeOffset?: number;

  /** How light its blades are for the air they feel: 8 by default */
  lockNumber?: number;
};

/** Everything about a helicopter that flying it takes. */
export type HelicopterOptions = {
  /** All of it, its fuel too */
  massKilograms: number;
  rotor: MainRotorInput;
  tailRotor: RotorInput;

  /** What its engines give at most between them, watts */
  maxPowerWatts: number;

  /** How high they keep it. 0 by default, where thinner air takes from it */
  ratedAltitudeMeters?: number;

  /** What they burn for it: 1e-7 by default, a small turbine's */
  fuelKilogramsPerJoule?: number;

  /** How much of the mass is fuel. Left out, it never runs dry */
  fuelKilograms?: number;

  /** From the nose to the tail, metres. By default as far as its rotors are */
  lengthMeters?: number;

  /** The flat plate that drags as much as its body does, m² */
  dragAreaSquareMeters?: number;

  /** Its side, and how far behind the mass that is: what points it on its way */
  sideAreaSquareMeters?: number;
  sideAreaAtMeters?: number;

  /** What it stands on: a skid is a wheel at each end, with a brake */
  wheels?: readonly WheelInput[];

  /**
   * What of it touches the ground besides, from `readCollisionShape`: it then
   * stands on its skids and strikes its tail. Its wheels are
   * used if `wheels` are left out. Without it, only the wheels touch
   */
  collision?: CollisionShape;

  /** The centre of mass in the model's frame, metres. Its origin by default */
  centreOfMass?: Vec3;

  /** Pitch, yaw and roll, kg m². By default from the mass and the length */
  inertiaKilogramSquareMeters?: Vec3;

  limits?: Partial<HelicopterLimits>;

  /** `attitude` holds the angles the stick asks for. `direct` holds nothing */
  control?: "attitude" | "direct";

  /** Which way the model faces */
  forward?: Vec3;
  up?: Vec3;
};
