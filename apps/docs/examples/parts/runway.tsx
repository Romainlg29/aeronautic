import { useInstance } from "@aeronautic/core/react";
import type { FC } from "react";
import {
  Color,
  InstancedMesh,
  LinearSRGBColorSpace,
  Matrix4,
  MeshStandardMaterial,
  PlaneGeometry,
} from "three";

/** Aged asphalt reflects about 12 % of the light, and wet about half that. */
const DRY = new Color().setRGB(0.12, 0.12, 0.12, LinearSRGBColorSpace);
const WET = new Color().setRGB(0.06, 0.06, 0.06, LinearSRGBColorSpace);

const LENGTH_METERS = 6000;
const WIDTH_METERS = 45;
const GRASS_METERS = 3000;
const SIDES = [-1, 1];

// Annex 14's centre line: 30 m stripes, 20 m apart
const STRIPE_METERS = 30;
const STRIPE_EVERY_METERS = 50;
const STRIPES = LENGTH_METERS / STRIPE_EVERY_METERS;

/** The centre line, a stripe at a time. */
const createCentreLine = () => {
  const stripes = new InstancedMesh(
    new PlaneGeometry(0.9, STRIPE_METERS).rotateX(-Math.PI / 2),
    new MeshStandardMaterial({ color: "#d8d8d4", roughness: 0.8 }),
    STRIPES,
  );
  const place = new Matrix4();

  for (let stripe = 0; stripe < STRIPES; stripe++) {
    place.setPosition(0, 0.02, (stripe - STRIPES / 2) * STRIPE_EVERY_METERS);
    stripes.setMatrixAt(stripe, place);
  }

  stripes.frustumCulled = false;

  return stripes;
};

/** A runway along Z at y = 0, and the grass round it. */
export const Runway: FC<{ isWet: boolean }> = ({ isWet }) => {
  const line = useInstance(createCentreLine, []);

  return (
    <>
      {/* Beside it, not under it: two planes that close flicker far off */}
      {SIDES.map((side) => (
        <mesh
          key={side}
          rotation-x={-Math.PI / 2}
          position-x={(side * (WIDTH_METERS + GRASS_METERS)) / 2}
        >
          <planeGeometry args={[GRASS_METERS, LENGTH_METERS]} />
          <meshStandardMaterial
            color="#59683f"
            roughness={1}
            envMapIntensity={0}
          />
        </mesh>
      ))}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[WIDTH_METERS, LENGTH_METERS]} />
        <meshStandardMaterial
          color={isWet ? WET : DRY}
          roughness={isWet ? 0.35 : 0.9}
          envMapIntensity={isWet ? 0.5 : 0}
        />
      </mesh>
      <primitive object={line} />
    </>
  );
};
