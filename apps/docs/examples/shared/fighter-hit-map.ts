import { readHitMap } from "@aeronautic/damage";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";
import { readsBytes } from "./fighter-flight-data";

/** What hits what of the fighter, as `hit-map-capture` wrote it ahead of time. */
export const useFighterHitMap = () => {
  const file = useLoader(FileLoader, `${basePath}/fighter.hitmap`, readsBytes);

  return useMemo(() => readHitMap(file as ArrayBuffer), [file]);
};
