import type { CameraShake as Shake } from "@aeronautic/core";
import { CameraShake } from "@aeronautic/core/react";
import { capturedLift } from "@aeronautic/flight-model";
import { type FC, type RefObject, useMemo } from "react";
import { useFighterFlightData } from "../shared/fighter-flight-data";
import type { ShakeSettings } from "./shake-controls";

const MASS_KILOGRAMS = 20_000;

/** The camera, shaken by what the wing chosen lifts as a gust strikes it. */
export const FighterShake: FC<{
  shake: RefObject<Shake | null>;
  settings: ShakeSettings;
}> = ({ shake, settings }) => {
  const data = useFighterFlightData();
  const lift = useMemo(() => capturedLift(data), [data]);

  return (
    <CameraShake
      ref={shake}
      gustMetersPerSecond={settings.gusts}
      strength={settings.strength}
      lift={settings.wing === "captured" ? lift : null}
      massKilograms={MASS_KILOGRAMS}
    />
  );
};
