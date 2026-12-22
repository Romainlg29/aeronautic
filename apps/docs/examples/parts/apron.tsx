import { type FC, useMemo } from "react";
import { Box3, Color, LinearSRGBColorSpace, type Object3D } from "three";

/**
 * Aged asphalt reflects about 12 % of the light, fresh about 5 %: Lawrence
 * Berkeley's measurements of pavement albedo.
 */
const ASPHALT = new Color().setRGB(0.12, 0.12, 0.12, LinearSRGBColorSpace);

/**
 * An aircraft stand is floodlit to an average of at least 20 lux: ICAO Annex
 * 14. The masts are many and high, so it comes from above.
 */
const APRON_LUX = 20;

/** The ground a model stands on, floodlit, its bounce on the underside. */
export const Apron: FC<{ model: Object3D; exposure: number }> = ({
  model,
  exposure,
}) => {
  const groundY = useMemo(() => {
    model.updateMatrixWorld(true);

    return new Box3().setFromObject(model).min.y;
  }, [model]);

  return (
    <>
      {/* A hemisphere light gives an upward face its intensity in lux */}
      <hemisphereLight args={["#ffffff", ASPHALT, APRON_LUX * exposure]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, groundY, 0]}>
        <planeGeometry args={[2000, 2000]} />
        <meshStandardMaterial color={ASPHALT} roughness={0.9} metalness={0} />
      </mesh>
    </>
  );
};
