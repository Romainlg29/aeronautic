import { useFrame } from "@react-three/fiber";
import { type FC, useRef } from "react";
import type { Group } from "three";
import { Exhaust } from "./shared/exhaust";
import { useFlyingFighter } from "./shared/fighter";
import { Stage } from "./shared/stage";

/**
 * Each nozzle of the glTF has an empty node on its exit, riding its vectoring
 * gimbal with its -Z pointing aft: what a plume's `target` sits it on.
 */
const EXHAUSTS = ["FX_Exhaust_L", "FX_Exhaust_R"];

/** A twin-engined fighter flying a lazy figure of eight, burners lit. */
const Fighter: FC = () => {
  const { scene, nodes } = useFlyingFighter();
  const body = useRef<Group>(null);

  useFrame(({ elapsed }) => {
    if (!body.current) return;

    const angle = elapsed * 0.5;

    body.current.rotation.set(
      Math.sin(angle * 0.5) * 0.2,
      Math.sin(angle) * 0.25,
      Math.sin(angle) * 0.5,
    );
    body.current.position.y = Math.sin(angle * 1.3) * 0.6;
  });

  return (
    <group ref={body}>
      <primitive object={scene} />
      {EXHAUSTS.map((name) => (
        <Exhaust key={name} target={nodes[name]} />
      ))}
    </group>
  );
};

/** Two plumes on two nodes of a loaded, moving model, placed with `target`. */
const OnAModel: FC = () => (
  <Stage camera={[17, 6, 24]} target={[0, 0, 9]} floor={-5} reflections>
    <Fighter />
  </Stage>
);

export default OnAModel;
