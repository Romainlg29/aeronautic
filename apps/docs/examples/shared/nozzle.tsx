import type { FC } from "react";
import { DoubleSide } from "three";

/** A bare engine can, its exit at the origin, facing +Z. */
export const Nozzle: FC<{ radiusMeters?: number }> = ({
  radiusMeters = 0.5,
}) => (
  <mesh position={[0, 0, -radiusMeters * 2]} rotation={[-Math.PI / 2, 0, 0]}>
    <cylinderGeometry
      args={[
        radiusMeters * 1.08,
        radiusMeters * 1.2,
        radiusMeters * 4,
        32,
        1,
        true,
      ]}
    />
    <meshStandardMaterial
      color="#3d424c"
      metalness={0.6}
      roughness={0.45}
      side={DoubleSide}
    />
  </mesh>
);
