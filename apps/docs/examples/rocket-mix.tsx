import { Afterburner } from "@aeronautic/afterburner/react";
import { type FC, useState } from "react";
import { DoubleSide, type Vector3Tuple } from "three";
import { Controls, Range } from "./shared/controls";
import { Stage } from "./shared/stage";

/** A cylinder is along Y: a quarter turn lays it along Z, its top aft. */
const ALONG_Z: Vector3Tuple = [-Math.PI / 2, 0, 0];

/** A rocket on its side, as on a test stand, its nozzle's exit at the origin. */
const Rocket: FC = () => (
  <>
    <mesh position={[0, 0, -4]} rotation={ALONG_Z}>
      <cylinderGeometry args={[1.2, 1.2, 6, 32]} />
      <meshStandardMaterial color="#d9dce2" roughness={0.6} />
    </mesh>
    <mesh position={[0, 0, -0.5]} rotation={ALONG_Z}>
      <cylinderGeometry args={[0.25, 0.46, 1, 24, 1, true]} />
      <meshStandardMaterial
        color="#3a3330"
        metalness={0.5}
        roughness={0.5}
        side={DoubleSide}
      />
    </mesh>
  </>
);

/** A kerolox engine whose mixture ratio you choose. */
const RocketMix: FC = () => {
  const [mixtureRatio, setMixtureRatio] = useState(2.36);

  return (
    <Stage
      camera={[-34, 5, 14]}
      target={[0, 0, 12]}
      overlay={
        <Controls>
          <Range
            label="O/F"
            reading={mixtureRatio.toFixed(2)}
            min={1.6}
            max={3.4}
            step={0.02}
            value={mixtureRatio}
            onChange={setMixtureRatio}
          />
        </Controls>
      }
    >
      <Rocket />
      <Afterburner
        preset="rocket-kerolox"
        propellant={{ fuel: "kerosene", mixtureRatio }}
      />
    </Stage>
  );
};

export default RocketMix;
