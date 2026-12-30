import {
  readInfraredSignature,
  readRadarCrossSection,
  readVisualSignature,
} from "@aeronautic/signatures";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";
import { readsBytes } from "./fighter-flight-data";

/**
 * How the fighter looks to a radar, to an infrared seeker and to the eye, as the
 * Rust commands captured it ahead of time: clean, and with its bay open.
 */
export const useFighterSignatures = () => {
  const [radarFile, infraredFile, visualFile] = useLoader(
    FileLoader,
    [
      `${basePath}/fighter.rcs`,
      `${basePath}/fighter.infrared`,
      `${basePath}/fighter.visual`,
    ],
    readsBytes,
  );

  return useMemo(
    () => ({
      radar: readRadarCrossSection(radarFile as ArrayBuffer),
      infrared: readInfraredSignature(infraredFile as ArrayBuffer),
      visual: readVisualSignature(visualFile as ArrayBuffer),
    }),
    [radarFile, infraredFile, visualFile],
  );
};

export type FighterSignatures = ReturnType<typeof useFighterSignatures>;
