import type { Vector3Node } from "@aeronautic/core";
import { max } from "three/tsl";
import { glowGas, scatterLight } from "./gas/light";
import { pushByEddies, mixGas } from "./gas/mixing";
import { shockCell, shockGas } from "./gas/shocks";
import type {
  PlumeFrame,
  PlumeStep,
  PlumeContext,
  PlumeFieldOptions,
  PlumeFieldSample,
  PlumeSampleContext,
} from "./plumeTypes";

/**
 * What the plume is at one point. Must be called inside an `Fn`.
 * @param frame The shared frame at the point
 * @param step How much the sample covers, and whether to draw the eddies
 * @param context The plume
 * @param options What is compiled in
 * @returns What the sample is
 * @example
 * ```tsx
 * import type { Vector3Node } from "@aeronautic/core";
 * import { type PlumeContext, plumeField, plumeFrame } from "@aeronautic/afterburner/nodes";
 * import { Fn, vec2, bool } from "three/tsl";
 *
 * declare const context: PlumeContext;
 *
 * const temperature = Fn(([point]: [Vector3Node]) => {
 *   const sample = plumeField(
 *     plumeFrame(point, context),
 *     { footprint: vec2(0.05), turbulent: bool(true) },
 *     context,
 *     { octaves: 2 },
 *   );
 *
 *   return sample.temperature;
 * });
 *
 * console.log(temperature);
 * ```
 */
export const plumeField = (
  frame: PlumeFrame,
  { footprint, turbulent }: PlumeStep,
  context: PlumeContext,
  options: PlumeFieldOptions,
): PlumeFieldSample => {
  const at = { ...frame, ...context, footprint, turbulent, frame, context };

  const pushed = { ...at, ...pushByEddies({ ...at, options }) };
  const mixed = { ...pushed, ...mixGas(pushed) };
  const shocked = { ...mixed, ...shockCell(mixed) };
  const gas = { ...shocked, ...shockGas(shocked) };

  const sample: PlumeSampleContext = {
    ...frame,
    context,
    mixture: gas.mixture,
    across: gas.across,
  };

  const temperature = max(
    options.hooks?.temperature?.(gas.shocked, sample) ?? gas.shocked,
    1,
  ).toVar();

  const { particles, thermal, band, extinction } = glowGas({
    ...gas,
    temperature,
  });

  const scattered = scatterLight({ ...gas, particles });
  const emitted = thermal.add(band).add(scattered) as unknown as Vector3Node;

  return {
    temperature,
    mixture: gas.mixture,
    extinction: extinction as unknown as Vector3Node,
    emission: options.hooks?.emission?.(emitted, sample) ?? emitted,
  };
};
