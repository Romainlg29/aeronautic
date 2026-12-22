import { type SceneFogUniforms, createSceneFog } from "@aeronautic/core";
import { Vector3 } from "three";
import { uniform } from "three/tsl";
import type { UniformNode } from "three/webgpu";
import { atmosphere } from "./atmosphere";
import type { PlumeAirNodes } from "./nodes/plumeTypes";
import {
  type AfterburnerProfile,
  defaultAfterburnerProfile,
  defaultAfterburnerQuality,
} from "./types";

// Every profile dial is a float but the sun's direction
type ScalarProfileKey = Exclude<keyof AfterburnerProfile, "sunDirection">;

/**
 * The uniforms an afterburner material is driven by.
 */
export type AfterburnerUniforms = {
  profile: {
    [Key in ScalarProfileKey]: UniformNode<"float", number>;
  } & { sunDirection: UniformNode<"vec3", Vector3> };

  /** The air the profile works out to, written with it */
  air: { [Key in keyof PlumeAirNodes]: UniformNode<"float", number> };

  /** Seconds, the plume's own clock */
  time: UniformNode<"float", number>;

  /** Most march iterations near, and once the eddies are dropped */
  nearSteps: UniformNode<"int", number>;
  midSteps: UniformNode<"int", number>;

  /** Length over distance below which a plume is not drawn */
  minScreenSpan: UniformNode<"float", number>;

  /** Metres one screen height covers at one metre out */
  screenScale: UniformNode<"float", number>;

  detailDistance: UniformNode<"float", number>;
  cheapDistance: UniformNode<"float", number>;

  /** The fog of the scene the plumes are drawn in, written every render */
  fog: SceneFogUniforms;
};

/**
 * Make the uniforms an afterburner material is driven by.
 * @param profile The air and the camera to start with
 * @returns Fresh uniforms
 * @example
 * ```tsx
 * import { createAfterburnerMaterial } from "@aeronautic/afterburner";
 * import { createAfterburnerUniforms } from "@aeronautic/afterburner/nodes";
 *
 * const uniforms = createAfterburnerUniforms();
 *
 * createAfterburnerMaterial({ uniforms });
 * ```
 */
export const createAfterburnerUniforms = (
  profile: AfterburnerProfile = defaultAfterburnerProfile(),
): AfterburnerUniforms => {
  const quality = defaultAfterburnerQuality();

  const shape = {
    sunDirection: uniform(new Vector3()).setName(
      "afterburner_sunDirection",
    ) as UniformNode<"vec3", Vector3>,
  } as AfterburnerUniforms["profile"];

  for (const key of Object.keys(profile) as (keyof AfterburnerProfile)[]) {
    if (key === "sunDirection") continue;

    shape[key] = uniform(profile[key]).setName(
      `afterburner_${key}`,
    ) as UniformNode<"float", number>;
  }

  const air = {} as AfterburnerUniforms["air"];

  for (const key of AIR_KEYS) {
    air[key] = uniform(1).setName(`afterburner_air_${key}`) as UniformNode<
      "float",
      number
    >;
  }

  const uniforms: AfterburnerUniforms = {
    profile: shape,
    air,
    time: uniform(0).setName("afterburner_time") as UniformNode<
      "float",
      number
    >,
    nearSteps: uniform(quality.nearSteps, "int") as UniformNode<"int", number>,
    midSteps: uniform(quality.midSteps, "int") as UniformNode<"int", number>,
    minScreenSpan: uniform(0) as UniformNode<"float", number>,
    screenScale: uniform(1) as UniformNode<"float", number>,
    detailDistance: uniform(900) as UniformNode<"float", number>,
    cheapDistance: uniform(3000) as UniformNode<"float", number>,
    fog: createSceneFog(),
  };

  writeAfterburnerProfile(uniforms, profile);

  return uniforms;
};

/**
 * Write a profile into a material's uniforms. Live, nothing rebuilds.
 * @param uniforms The uniforms
 * @param profile The air and the camera
 * @example
 * ```tsx
 * import { resolveAfterburnerProfile } from "@aeronautic/afterburner";
 * import { createAfterburnerUniforms, writeAfterburnerProfile } from "@aeronautic/afterburner/nodes";
 *
 * const uniforms = createAfterburnerUniforms();
 *
 * writeAfterburnerProfile(uniforms, resolveAfterburnerProfile({ exposure: 2 }));
 * ```
 */
export const writeAfterburnerProfile = (
  uniforms: AfterburnerUniforms,
  profile: AfterburnerProfile,
) => {
  for (const key of Object.keys(
    uniforms.profile,
  ) as (keyof AfterburnerProfile)[]) {
    if (key === "sunDirection") {
      uniforms.profile.sunDirection.value.fromArray(profile.sunDirection);
    } else {
      uniforms.profile[key].value = profile[key];
    }
  }

  const air = atmosphere(profile);

  uniforms.air.temperatureKelvin.value = air.temperatureKelvin;
  uniforms.air.pressure.value = air.pressure;
  uniforms.air.density.value = air.density;
  uniforms.air.sound.value = air.soundMetersPerSecond;
  uniforms.air.ram.value = air.ram;
};

const AIR_KEYS: (keyof PlumeAirNodes)[] = [
  "temperatureKelvin",
  "pressure",
  "density",
  "sound",
  "ram",
];
