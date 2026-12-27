import { useFrame } from "@react-three/fiber";
import { type FC, useRef } from "react";
import { type Group, type Object3D, Vector3 } from "three";

const SIZE_METERS = 900_000;
const SQUARES = 360;
const SQUARE_METERS = SIZE_METERS / SQUARES;

const at = new Vector3();

/** Flat ground to the horizon, in squares, kept under what flies over it. */
export const FlownGround: FC<{ of: Object3D }> = ({ of }) => {
  const ground = useRef<Group>(null);

  useFrame(() => {
    at.setFromMatrixPosition(of.matrixWorld);
    ground.current?.position.set(
      Math.round(at.x / SQUARE_METERS) * SQUARE_METERS,
      0,
      Math.round(at.z / SQUARE_METERS) * SQUARE_METERS,
    );
  });

  return (
    <group ref={ground}>
      <mesh rotation-x={-Math.PI / 2} position-y={-5}>
        <planeGeometry args={[SIZE_METERS, SIZE_METERS]} />
        <meshBasicMaterial color="#3d4a3a" />
      </mesh>
      <gridHelper args={[SIZE_METERS, SQUARES, "#5d6b55", "#5d6b55"]} />
    </group>
  );
};
