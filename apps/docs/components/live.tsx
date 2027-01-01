"use client";

import dynamic from "next/dynamic";
import type { ComponentType, FC } from "react";

const Loading = () => <div className="example example-fallback">Starting…</div>;

// Browser only: three/webgpu has nothing to render on the server
const load = (
  module: () => Promise<{ default: ComponentType }>,
): ComponentType => dynamic(module, { ssr: false, loading: Loading });

const EXAMPLES = {
  "basic-jet": load(() => import("@/examples/basic-jet")),
  "presets-gallery": load(() => import("@/examples/presets-gallery")),
  "altitude-sweep": load(() => import("@/examples/altitude-sweep")),
  "on-a-model": load(() => import("@/examples/on-a-model")),
  "nozzle-shapes": load(() => import("@/examples/nozzle-shapes")),
  "throttle-ref": load(() => import("@/examples/throttle-ref")),
  "rocket-mix": load(() => import("@/examples/rocket-mix")),
  "wing-vapor": load(() => import("@/examples/wing-vapor")),
  "any-shape": load(() => import("@/examples/any-shape")),
  contrails: load(() => import("@/examples/contrails")),
  lights: load(() => import("@/examples/lights")),
  countermeasures: load(() => import("@/examples/countermeasures")),
  gunfire: load(() => import("@/examples/gunfire")),
  "bullet-impacts": load(() => import("@/examples/bullet-impacts")),
  "chaff-in-the-sun": load(() => import("@/examples/chaff-in-the-sun")),
  "countermeasures-altitude": load(
    () => import("@/examples/countermeasures-altitude"),
  ),
  explosions: load(() => import("@/examples/explosions")),
  "battle-damage": load(() => import("@/examples/battle-damage")),
  "hit-map": load(() => import("@/examples/hit-map")),
  "engine-sound": load(() => import("@/examples/engine-sound")),
  "helicopter-sound": load(() => import("@/examples/helicopter-sound")),
  rotor: load(() => import("@/examples/rotor")),
  landing: load(() => import("@/examples/landing")),
  "camera-shake": load(() => import("@/examples/camera-shake")),
  signatures: load(() => import("@/examples/signatures")),
  "one-flight": load(() => import("@/examples/one-flight")),
  "the-controls": load(() => import("@/examples/the-controls")),
  "thrust-vectoring": load(() => import("@/examples/thrust-vectoring")),
  "fly-the-fighter": load(() => import("@/examples/fly-the-fighter")),
  "take-off-and-land": load(() => import("@/examples/take-off-and-land")),
  "fly-a-propeller-aircraft": load(
    () => import("@/examples/fly-a-propeller-aircraft"),
  ),
  "fly-a-helicopter": load(() => import("@/examples/fly-a-helicopter")),
  "cockpit-hud": load(() => import("@/examples/cockpit-hud")),
  "over-yokohama": load(() => import("@/examples/over-yokohama")),
  "atmosphere-plume": load(() => import("@/examples/atmosphere-plume")),
  "atmosphere-vapor": load(() => import("@/examples/atmosphere-vapor")),
  "atmosphere-contrails": load(() => import("@/examples/atmosphere-contrails")),
  "atmosphere-lights": load(() => import("@/examples/atmosphere-lights")),
  "atmosphere-countermeasures": load(
    () => import("@/examples/atmosphere-countermeasures"),
  ),
} satisfies Record<string, ComponentType>;

export type ExampleName = keyof typeof EXAMPLES;

/**
 * One live example.
 * @param props Which example
 * @returns The example
 */
export const Live: FC<{ name: ExampleName }> = ({ name }) => {
  const Example = EXAMPLES[name];

  return <Example />;
};
