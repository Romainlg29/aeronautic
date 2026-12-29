import { readFlightData } from "@aeronautic/flight-model";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";

/** For a loader of files that are read as bytes. */
export const readsBytes = (loader: FileLoader<unknown>) => {
  loader.setResponseType("arraybuffer");
};

/** The fighter as the `flight-capture` command captured it ahead of time. */
export const useFighterFlightData = () => {
  const file = useLoader(FileLoader, `${basePath}/fighter.flight`, readsBytes);

  return useMemo(() => readFlightData(file as ArrayBuffer), [file]);
};
