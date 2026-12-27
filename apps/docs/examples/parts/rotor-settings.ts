import type { SurfaceName } from "@aeronautic/rotor";
import type { Vector3Tuple } from "three";

/** How high the hub is over the wheels, metres. */
export const HUB_METERS = 3.8;

/** The ground of each surface: its name, and what it looks like. */
export const GROUNDS = {
  dust: { label: "Dry dust", color: "#8f7753", roughness: 1 },
  sand: { label: "Sand", color: "#b59c6e", roughness: 1 },
  snow: { label: "Fresh snow", color: "#dfe6ec", roughness: 0.9 },
  water: { label: "The sea", color: "#0f2c38", roughness: 0.25 },
  hard: { label: "Concrete", color: "#6d6f70", roughness: 0.95 },
} as const satisfies Record<SurfaceName, object>;

/** Where it is looked at from, at the height it hovers. */
export const VIEWS = {
  ground: { label: "From the ground", camera: [-46, 5, -30], up: 0.6 },
  above: { label: "From above", camera: [-34, 34, -34], up: 0.4 },
  blades: { label: "At the blades", camera: [-10, 21, -13], up: 1 },
} as const satisfies Record<
  string,
  { label: string; camera: Vector3Tuple; up: number }
>;

export type RotorChoices = {
  view: keyof typeof VIEWS;
  surface: SurfaceName;
  heightMeters: number;
  airspeedMetersPerSecond: number;

  /** How fast it turns, over its speed in flight */
  rotorShare: number;
  humidity: number;

  /** The shutter's speed, as a camera writes it: one over the seconds */
  shutter: number;
};

/** Low over a dry field, on a damp day. */
export const START_SETTINGS: RotorChoices = {
  view: "ground",
  surface: "dust",
  heightMeters: 6,
  airspeedMetersPerSecond: 0,
  rotorShare: 1,
  humidity: 0.9,
  shutter: 48,
};
