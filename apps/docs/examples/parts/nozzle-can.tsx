import { nozzleOutlineFit } from "@aeronautic/afterburner/physics";
import { type FC, useMemo } from "react";
import { DoubleSide, Path, Shape } from "three";

/** An outline: its radius in a direction round the axis, in nozzle radii. */
export type Outline = (angle: number) => number;

const STEPS = 128;

/** A superellipse's outline, for a can that fits its plume. */
export const superellipse = (aspect: number, squareness: number): Outline => {
  const { areaScale } = nozzleOutlineFit(aspect, squareness);
  const width = areaScale * Math.sqrt(aspect);
  const height = areaScale / Math.sqrt(aspect);

  return (angle) =>
    ((Math.abs(Math.cos(angle)) / width) ** squareness +
      (Math.abs(Math.sin(angle)) / height) ** squareness) **
    (-1 / squareness);
};

/** Traces an outline as a closed path. */
const trace = <Traced extends Path>(
  path: Traced,
  outline: Outline,
  radiusMeters: number,
) => {
  path.moveTo(outline(0) * radiusMeters, 0);

  for (let step = 1; step <= STEPS; step += 1) {
    const angle = (step / STEPS) * Math.PI * 2;
    const radius = outline(angle) * radiusMeters;

    path.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
  }

  return path;
};

/** The can's wall, seen down its axis: a tenth of the radius thick. */
const wall = (outline: Outline, radiusMeters: number) => {
  const shape = trace(new Shape(), outline, radiusMeters * 1.1);

  shape.holes.push(trace(new Path(), outline, radiusMeters));

  return shape;
};

/** An engine can with any exit, its exit at the origin, facing +Z. */
export const NozzleCan: FC<{
  outline: Outline;
  radiusMeters: number;
  rollRadians: number;
}> = ({ outline, radiusMeters, rollRadians }) => {
  const shape = useMemo(
    () => wall(outline, radiusMeters),
    [outline, radiusMeters],
  );

  // It extrudes along its own +Z: a half turn about Y sends that upstream
  return (
    <group rotation-z={rollRadians}>
      <mesh rotation-y={Math.PI}>
        <extrudeGeometry
          args={[shape, { depth: radiusMeters * 4, bevelEnabled: false }]}
        />
        <meshStandardMaterial
          color="#3d424c"
          metalness={0.6}
          roughness={0.45}
          side={DoubleSide}
        />
      </mesh>
    </group>
  );
};
