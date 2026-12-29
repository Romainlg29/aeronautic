import { AfterburnerBatch } from "@aeronautic/afterburner/react";
import { type FC, useState } from "react";
import { Controls, Range, Toggle } from "./shared/controls";
import { Exhaust } from "./shared/exhaust";
import { useFlyingFighter } from "./shared/fighter";
import { Stage } from "./shared/stage";

const EXHAUSTS = ["FX_Exhaust_L", "FX_Exhaust_R"];

/** Constants: a new number of lights recompiles every lit material. */
const LIT = { lights: 1 };
const UNLIT = { lights: 0 };

const Fighter: FC = () => {
  const { scene, nodes } = useFlyingFighter();

  return (
    <>
      <primitive object={scene} />
      {EXHAUSTS.map((name) => (
        <Exhaust key={name} target={nodes[name]} />
      ))}
    </>
  );
};

/** A fighter low over the sea at night, lit by its own burners. */
const BurnerLight: FC = () => {
  const [heightMeters, setHeightMeters] = useState(5);
  const [isLit, setIsLit] = useState(true);

  return (
    <Stage
      camera={[-13, 9, 25]}
      target={[0, -3, 9]}
      floor={null}
      sky={false}
      overlay={
        <Controls>
          <Range
            label="height"
            reading={`${heightMeters} m`}
            min={3}
            max={40}
            step={1}
            value={heightMeters}
            onChange={setHeightMeters}
          />
          <Toggle label="burners' light" value={isLit} onChange={setIsLit} />
        </Controls>
      }
    >
      {/* What is left of the dusk */}
      <hemisphereLight args={["#8090b0", "#101010", 0.6]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -heightMeters, 0]}>
        <planeGeometry args={[4000, 4000]} />
        <meshStandardMaterial color="#0c2a44" roughness={0.2} />
      </mesh>
      <AfterburnerBatch preset="afterburner" quality={isLit ? LIT : UNLIT}>
        <Fighter />
      </AfterburnerBatch>
    </Stage>
  );
};

export default BurnerLight;
