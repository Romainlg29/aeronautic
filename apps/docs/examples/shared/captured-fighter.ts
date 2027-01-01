import { readCapture } from "@aeronautic/core";
import { buildAircraft, capturedLift } from "@aeronautic/flight-model";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";
import { readsBytes, useFighterFlightData } from "./fighter-flight-data";
import { FIGHTER_ENGINES } from "./flown-aircraft";

/**
 * The fighter as the Rust commands captured it ahead of time: its shape to 8 mm,
 * and how it flies from the flow solved round it. Nothing is measured here.
 */
export const useCapturedFighter = () => {
  const shapeFile = useLoader(
    FileLoader,
    `${basePath}/fighter.shape`,
    readsBytes,
  );
  const data = useFighterFlightData();

  return useMemo(
    () => ({
      shape: readCapture(shapeFile as ArrayBuffer),
      lift: capturedLift(data),
      aircraft: buildAircraft(data, {
        massKilograms: 20_000,
        engines: FIGHTER_ENGINES,
      }),
    }),
    [shapeFile, data],
  );
};
