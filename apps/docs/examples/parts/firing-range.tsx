import type { ImpactSurface } from "@aeronautic/gunfire";
import type { ThreeEvent } from "@react-three/fiber";
import type { FC, Ref } from "react";
import type { Group, Vector3Tuple } from "three";

/** What there is to aim at, metres. */
export const TARGETS: Record<
  ImpactSurface,
  { label: string; at: Vector3Tuple }
> = {
  soil: { label: "soil", at: [-4, 0, 6] },
  water: { label: "water", at: [10, 0, 2] },
  metal: { label: "metal", at: [0.4, 1.6, -4] },
};

/** Two containers, one across the other. */
const CONTAINERS: readonly { at: Vector3Tuple; color: string }[] = [
  { at: [-1.6, 1.3, -7], color: "#7a4a35" },
  { at: [1.8, 1.3, -9], color: "#4d5f66" },
];

const FLAT: Vector3Tuple = [-Math.PI / 2, 0, 0];

type FiringRangeProps = {
  /** Its meshes, each with its `surface` in its `userData` */
  ref: Ref<Group>;
  onHit: (event: ThreeEvent<MouseEvent>) => void;
};

/** A shore with containers on it: soil, water and metal to shoot at. */
export const FiringRange: FC<FiringRangeProps> = ({ ref, onHit }) => (
  <group ref={ref} onClick={onHit}>
    <mesh
      rotation={FLAT}
      position={[-96, 0, 0]}
      userData={{ surface: "soil" satisfies ImpactSurface }}
    >
      <planeGeometry args={[204, 400]} />
      <meshStandardMaterial color="#86704f" roughness={1} />
    </mesh>
    <mesh
      rotation={FLAT}
      position={[106, 0, 0]}
      userData={{ surface: "water" satisfies ImpactSurface }}
    >
      <planeGeometry args={[200, 400]} />
      <meshStandardMaterial color="#1b4358" roughness={0.35} />
    </mesh>
    {CONTAINERS.map(({ at, color }) => (
      <mesh
        key={color}
        position={at}
        userData={{ surface: "metal" satisfies ImpactSurface }}
      >
        <boxGeometry args={[3, 2.6, 6]} />
        <meshStandardMaterial color={color} roughness={0.7} metalness={0.3} />
      </mesh>
    ))}
  </group>
);
