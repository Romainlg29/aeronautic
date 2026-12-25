import { radiansToDegrees } from "@aeronautic/core";
import type { HudReadoutOptions } from "./readout";
import type { HudReadoutName } from "./symbolTypes";

/**
 * The numbers round the scales, by name: the load factor and the most it has
 * been, the Mach number and the angle of attack.
 * @internal
 */
export const NAMED_READOUTS: ReadonlyMap<
  string | undefined,
  HudReadoutOptions
> = new Map<HudReadoutName, HudReadoutOptions>([
  [
    "loadFactor",
    {
      label: "G",
      decimals: 1,
      position: [-0.18, 0.095],
      value: ({ flight }) => flight.loadFactor,
    },
  ],
  [
    "mach",
    {
      label: "M",
      decimals: 2,
      position: [-0.18, -0.095],
      value: ({ flight }) => flight.mach,
    },
  ],
  [
    "peakLoadFactor",
    {
      label: "G",
      decimals: 1,
      position: [-0.18, -0.112],
      value: ({ peakLoadFactor }) => peakLoadFactor,
    },
  ],
  [
    "angleOfAttackReadout",
    {
      label: "A",
      decimals: 1,
      position: [0.125, -0.095],
      value: ({ flight }) => radiansToDegrees(flight.angleOfAttackRadians),
    },
  ],
]) as ReadonlyMap<string | undefined, HudReadoutOptions>;
