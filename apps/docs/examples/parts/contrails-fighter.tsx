import type { ContrailsSettings } from "@aeronautic/contrails";
import {
  ageAtDilution,
  humidityOverWater,
} from "@aeronautic/contrails/physics";
import {
  ContrailEngine,
  Contrails,
  type ContrailsHandle,
} from "@aeronautic/contrails/react";
import {
  degreesToRadians,
  STANDARD_GRAVITY,
  standardAtmosphere,
} from "@aeronautic/core";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useRef } from "react";
import type { Group } from "three";
import { useFlyingFighter } from "../shared/fighter";
import { useReadout, written } from "../shared/readout";
import { type ContrailsChoices, ENGINES, FLIGHTS } from "./contrails-controls";

/** Cruise: Mach 0.85 at the tropopause. */
const AIRSPEED_METERS_PER_SECOND = 250;

/** What lights the trails. */
export type ContrailsLight = Pick<
  ContrailsSettings,
  "sunDirection" | "sunColor" | "sunIntensity" | "skyColor" | "skyIntensity"
>;

/** What the trails are doing, in words. */
const describe = ({ state }: ContrailsHandle) => {
  const air = written.celsius(state.air.temperatureKelvin);
  const threshold = written.celsius(state.criterion.thresholdKelvin);

  if (!state.visible) {
    return `${air}, warmer than the ${threshold} a contrail needs: none forms`;
  }

  const behindMeters =
    ageAtDilution(state.formation.dilution) * AIRSPEED_METERS_PER_SECOND;

  const fate = state.persistent ? "it persists" : "it fades";

  return (
    `${air}, under the ${threshold} threshold · ` +
    `forms ${behindMeters.toFixed(0)} m behind · ` +
    `${(state.fuelPerMeterKilograms * 1000).toFixed(1)} g of fuel a metre · ` +
    `${written.percent(state.iceHumidity)} over ice: ${fate}`
  );
};

/** The fighter at cruise or in a turn, its contrails from its two nozzles. */
export const ContrailsFighter: FC<{
  settings: ContrailsChoices;
  light: ContrailsLight;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ settings, light, line }) => {
  const { scene, nodes } = useFlyingFighter();
  const heading = useRef<Group>(null);
  const trails = useRef<ContrailsHandle>(null);
  const { altitudeMeters, iceHumidity, fuel } = settings;
  const bank = degreesToRadians(FLIGHTS[settings.flight].bankDegrees);

  // Asked for over ice, which decides a contrail; the air takes it over water
  const relativeHumidity = humidityOverWater(
    iceHumidity,
    standardAtmosphere(altitudeMeters).temperatureKelvin,
  );

  useFrame((_state, deltaSeconds) => {
    if (!heading.current) return;

    // A level turn: g tan φ / V
    heading.current.rotation.y +=
      ((STANDARD_GRAVITY * Math.tan(bank)) / AIRSPEED_METERS_PER_SECOND) *
      deltaSeconds;
  });

  useReadout(line, () =>
    trails.current ? describe(trails.current) : undefined,
  );

  return (
    <group ref={heading}>
      <group rotation-z={bank}>
        <primitive object={scene} />
        {/* The mass and span are the defaults, a heavy fighter's */}
        <Contrails
          ref={trails}
          {...light}
          airspeedMetersPerSecond={AIRSPEED_METERS_PER_SECOND}
          loadFactor={1 / Math.cos(bank)}
          throttle={ENGINES[settings.engines].throttle}
          altitudeMeters={altitudeMeters}
          relativeHumidity={relativeHumidity}
          fuel={fuel}
          lengthSeconds={20}
        >
          <ContrailEngine target={nodes.FX_Exhaust_L} />
          <ContrailEngine target={nodes.FX_Exhaust_R} />
        </Contrails>
      </group>
    </group>
  );
};
