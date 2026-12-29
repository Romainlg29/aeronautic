import { readCapture } from "@aeronautic/core";
import {
  buildAircraft,
  capturedLift,
  readFlightData,
} from "@aeronautic/flight-model";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";
import { FIGHTER_ENGINES } from "./flown-aircraft";

const readsBytes = (loader: FileLoader<unknown>) => {
  loader.setResponseType("arraybuffer");
};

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
  const flightFile = useLoader(
    FileLoader,
    `${basePath}/fighter.flight`,
    readsBytes,
  );

  return useMemo(() => {
    const data = readFlightData(flightFile as ArrayBuffer);

    return {
      shape: readCapture(shapeFile as ArrayBuffer),
      lift: capturedLift(data),
      aircraft: buildAircraft(data, {
        massKilograms: 20_000,
        engines: FIGHTER_ENGINES,
      }),
    };
  }, [shapeFile, flightFile]);
};
