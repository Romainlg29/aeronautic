import { moistAir, type MoistAir } from "@aeronautic/core";
import type { Contrails } from "./Contrails";
import type { ContrailsState } from "./contrailsOptions";
import { runEngines } from "./engines";
import type { TrailFlight } from "./history";
import { iceHumidity } from "./ice";
import {
  ageAtDilution,
  plumeAt,
  plumeFormation,
  schmidtAppleman,
} from "./plume";
import { fitPuffLevels } from "./puffs";
import { TRAIL_MIN_AGE_SECONDS } from "./trailAges";
import type { ContrailFlight } from "./types";
import { buoyancyFrequency, wake, type Wake } from "./wake";

type WorkedOut = { state: ContrailsState; flight: TrailFlight };

/** The free stream's way in the canonical frame, and what it carries */
const trailFlight = (
  flight: ContrailFlight,
  wakeNow: Wake,
  fuelPerMeterKilograms: number,
): TrailFlight => {
  const cosBeta = Math.cos(flight.sideslipRadians);

  return {
    speedMetersPerSecond: Math.max(flight.airspeedMetersPerSecond, 0),
    cosAlpha: Math.cos(flight.angleOfAttackRadians) * cosBeta,
    sinAlpha: Math.sin(flight.angleOfAttackRadians) * cosBeta,

    // From the right is towards +z, the left wing
    flowZ: Math.sin(flight.sideslipRadians),
    wake: wakeNow,
    fuelPerMeterKilograms,
  };
};

const workWake = (contrails: Contrails, air: MoistAir, speed: number): Wake => {
  const { altitudeMeters, temperatureOffsetKelvin } = contrails._air;

  return wake(
    {
      massKilograms: contrails._airframe.massKilograms,
      loadFactor: contrails._flight.loadFactor,
      spanMeters: contrails._airframe.spanMeters,
      airspeedMetersPerSecond: speed,
    },
    {
      densityKilogramsPerCubicMeter: air.densityKilogramsPerCubicMeter,
      buoyancyRadiansPerSecond: buoyancyFrequency(
        altitudeMeters,
        temperatureOffsetKelvin,
      ),
    },
  );
};

/**
 * Work the physics out: the air, the engines, the wake and where the
 * plume forms.
 * @param contrails Whose it is
 * @returns The state, and the flight the history keeps
 * @internal
 */
export const workOut = (contrails: Contrails): WorkedOut => {
  const { _airframe: airframe, _flight: flight, _fuel: fuel } = contrails;
  const { altitudeMeters, relativeHumidity, temperatureOffsetKelvin } =
    contrails._air;
  const air = moistAir(
    altitudeMeters,
    relativeHumidity,
    temperatureOffsetKelvin,
  );
  const speed = Math.max(flight.airspeedMetersPerSecond, 0);
  const running = runEngines(airframe, flight, air);
  const { thrustNewtons, fuelKilogramsPerSecond, reheat } = running;

  // The share of the fuel's heat that pushes: a quarter dry, a sixth at full
  // reheat
  const efficiency = Math.min(
    (speed * thrustNewtons) /
      Math.max(fuelKilogramsPerSecond * fuel.heatJoulesPerKilogram, 1e-9),
    0.9,
  );
  const fuelPerMeterKilograms =
    fuelKilogramsPerSecond /
    Math.max(speed, 1) /
    Math.max(airframe.engines.length, 1);
  const formation = plumeFormation(air, fuel, efficiency);
  const wakeNow = workWake(contrails, air, speed);

  contrails._emission = { fuelPerMeterKilograms, efficiency, formation };
  contrails._plumeAir = air;
  contrails._startSeconds = ageAtDilution(formation.dilution);
  contrails._widths.fill(
    contrails._lengthSeconds,
    (age) => plumeAt(age, contrails._emission, air, fuel).sigmaMeters,
  );

  const humidity = iceHumidity(air);

  return {
    state: {
      air,
      iceHumidity: humidity,
      criterion: schmidtAppleman(air, fuel, efficiency),
      formation,
      efficiency,
      reheat,
      thrustNewtons,
      fuelPerMeterKilograms,
      wake: wakeNow,
      visible:
        Number.isFinite(formation.dilution) &&
        speed > 0 &&
        fuelPerMeterKilograms > 0,
      persistent: Number.isFinite(formation.freezeDilution) && humidity > 1,
    },
    flight: trailFlight(flight, wakeNow, fuelPerMeterKilograms),
  };
};

/**
 * Work the physics out again, and keep it.
 * @param contrails Whose it is
 * @internal
 */
export const work = (contrails: Contrails) => {
  const { state, flight } = workOut(contrails);

  contrails._state = state;
  contrails._trailFlight = flight;
  contrails._plumeStale = true;
  contrails._notify();
};

/**
 * Work out the plume at its ages, and the grids its puffs are left on: as
 * many as its turbulence asks and there is room for.
 * @param contrails Whose it is
 * @internal
 */
export const refreshPlume = (contrails: Contrails) => {
  const { _ages: ages, _plumeAir: air } = contrails;

  contrails._plumeStale = false;

  if (!contrails._state.visible || !air) {
    contrails._levels = [];

    return;
  }

  for (let index = 0; index < ages.length; index++) {
    const plume = plumeAt(
      ages[index],
      contrails._emission,
      air,
      contrails._fuel,
    );

    contrails._sigma[index] = plume.sigmaMeters;
    contrails._extinction[index] = plume.extinctionMeters;
  }

  // The drawn trail ends at its length, not at a cut
  contrails._extinction[ages.length - 1] = 0;
  contrails._levels = fitPuffLevels(
    contrails._widths.at,
    {
      startSeconds: Math.max(contrails._startSeconds, TRAIL_MIN_AGE_SECONDS),
      oldestSeconds: contrails._lengthSeconds,
      speedMetersPerSecond: contrails._trailFlight.speedMetersPerSecond,
    },
    contrails._quality.puffs,
  );
};
