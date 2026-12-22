import {
  burnTime,
  FLARE,
  flareAtPressure,
  flareLight,
  grainAt,
  terminalSpeed,
} from "@aeronautic/countermeasures/physics";
import {
  Countermeasures,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import {
  AIR_GAS_CONSTANT,
  exposureEv100,
  standardAtmosphere,
} from "@aeronautic/core";
import type { FC, RefObject } from "react";
import { useFlyingFighter } from "../shared/fighter";
import { useReadout } from "../shared/readout";
import { AIRSPEEDS } from "./chaff-controls";
import type { FlareSettings } from "./flare-controls";

/**
 * A full moon lights the ground to about 0.25 lux at most, and the smoke from
 * overhead with it. The flares light the rest.
 */
const MOON_LUX = 0.25;
const OVERHEAD = [0, 1, 0] as const;
const WHITE = [1, 1, 1] as const;

const mju7 = FLARE.mju7;
const freshGrain = grainAt(mju7, 0);
const still = flareLight(mju7, freshGrain);

/** The MJU-7 at an altitude: slower to burn in thinner air, faster to fall. */
const flareAt = (altitudeMeters: number, airspeedMetersPerSecond: number) => {
  const { pressurePascals, temperatureKelvin } =
    standardAtmosphere(altitudeMeters);
  const densityKilogramsPerCubicMeter =
    pressurePascals / (AIR_GAS_CONSTANT * temperatureKelvin);

  // As it leaves: the airspeed, and the cartridge's throw square to it
  const thrown = flareLight(mju7, freshGrain, {
    speedMetersPerSecond: Math.hypot(
      airspeedMetersPerSecond,
      mju7.ejectionMetersPerSecond,
    ),
    densityKilogramsPerCubicMeter,
  });

  return {
    thrownCandelas: thrown.intensityCandelas,
    burnSeconds: burnTime(flareAtPressure(mju7, pressurePascals)),
    fallMetersPerSecond: terminalSpeed(mju7, densityKilogramsPerCubicMeter),
  };
};

const kilocandelas = (candelas: number) =>
  `${(candelas / 1000).toFixed(0)} kcd`;

/** What is in the air, in words. */
const describe = (
  flares: CountermeasuresHandle,
  flare: ReturnType<typeof flareAt>,
) =>
  [
    `${flares.state.burning} burning, ${flares.state.pending} to come`,
    `each ${kilocandelas(still.intensityCandelas)} still, ` +
      `${kilocandelas(flare.thrownCandelas)} at the grain as thrown, ` +
      `lit after ${mju7.ignitionDelaySeconds} s ` +
      `for ${flare.burnSeconds.toFixed(1)} s`,
    `${flares.state.smoking} smoke trails`,
    `falling at ${flare.fallMetersPerSecond.toFixed(0)} m/s once slowed`,
    `${flares.state.chaffClouds} chaff clouds, sinking at ` +
      `${flares.chaffFallMetersPerSecond.toFixed(2)} m/s`,
  ].join(" · ");

type FlaringFighterProps = {
  /** What it lets go, to fire it */
  countermeasures: RefObject<CountermeasuresHandle | null>;
  settings: FlareSettings;

  line: RefObject<HTMLSpanElement | null>;
};

/** The fighter at night, its two dispensers under its tail. */
export const FlaringFighter: FC<FlaringFighterProps> = ({
  countermeasures,
  settings,
  line,
}) => {
  const { scene } = useFlyingFighter();
  const { altitudeMeters, visibilityMeters, salvo, burst } = settings;
  const { metersPerSecond } = AIRSPEEDS[settings.airspeed];
  const exposure = exposureEv100(settings.ev100);

  useReadout(line, () => {
    if (!countermeasures.current) return;

    return describe(
      countermeasures.current,
      flareAt(altitudeMeters, metersPerSecond),
    );
  });

  return (
    <>
      <primitive object={scene} />
      <Countermeasures
        ref={countermeasures}
        salvo={salvo}
        burst={burst}
        airspeedMetersPerSecond={metersPerSecond}
        altitudeMeters={altitudeMeters}
        visibilityMeters={visibilityMeters}
        exposure={exposure}
        sunDirection={OVERHEAD}
        sunColor={WHITE}
        sunIntensity={MOON_LUX * exposure}
      />
      {/* A hemisphere light gives an upward face its intensity in lux */}
      <hemisphereLight args={["#ffffff", "#000000", MOON_LUX * exposure]} />
    </>
  );
};
