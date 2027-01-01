import { readCollisionShape } from "@aeronautic/flight-model";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { FileLoader } from "three";
import { basePath } from "@/lib/shared";
import { readsBytes } from "./fighter-flight-data";

/** What of the fighter touches the ground, as `collision-capture` found it. */
export const useFighterCollision = () => {
  const file = useLoader(
    FileLoader,
    `${basePath}/fighter.collision`,
    readsBytes,
  );

  return useMemo(() => readCollisionShape(file as ArrayBuffer), [file]);
};
