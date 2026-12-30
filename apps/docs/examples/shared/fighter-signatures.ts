import {
  readInfraredSignature,
  readRadarCrossSection,
} from "@aeronautic/signatures";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";
import { readsBytes } from "./fighter-flight-data";

/**
 * How the fighter looks to a radar and to an infrared seeker, as the Rust
 * commands captured it ahead of time: clean, and with its bay open.
 */
export const useFighterSignatures = () => {
  const [radarFile, infraredFile] = useLoader(
    FileLoader,
    [`${basePath}/fighter.rcs`, `${basePath}/fighter.infrared`],
    readsBytes,
  );

  return useMemo(
    () => ({
      radar: readRadarCrossSection(radarFile as ArrayBuffer),
      infrared: readInfraredSignature(infraredFile as ArrayBuffer),
    }),
    [radarFile, infraredFile],
  );
};

export type FighterSignatures = ReturnType<typeof useFighterSignatures>;
