import { AfterburnerBatch } from "@aeronautic/afterburner/react";
import { ContrailEngine, Contrails } from "@aeronautic/contrails/react";
import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { useFlight, useInstance } from "@aeronautic/core/react";
import { Countermeasures } from "@aeronautic/countermeasures/react";
import { Lights } from "@aeronautic/lights/react";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
  type WingVaporHandle,
} from "@aeronautic/wing-vapor/react";
import { useFrame } from "@react-three/fiber";
import { type FC, useRef } from "react";
import type { Group, Vector3Tuple } from "three";
import { Exhaust } from "@/examples/shared/exhaust";
import { airframeOnly, useFighter } from "@/examples/shared/fighter";
import { FighterLights } from "@/examples/shared/fighter-lights";
import { BLACKBODY_CANDELAS_PER_SQUARE_METER } from "@/examples/shared/skies";
import { FakeFlight } from "./fake-flight";
import type { Pilot } from "./pilot";
import { SUN } from "./skies";

const FORWARD: Vector3Tuple = [0, 0, -1];
const LONGEST_FRAME_SECONDS = 0.1;

// The camera's exposure at night, in a plume's unit and in cd/m²: the sky
// brings each down from there by day
const NIGHT_EXPOSURE = 8;
const NIGHT_CANDELA_EXPOSURE =
  NIGHT_EXPOSURE / BLACKBODY_CANDELAS_PER_SQUARE_METER;

/**
 * The fighter, turning in place at the keyboard's rates, with every effect on
 * it reading the flight the keyboard writes.
 */
export const FlyingFighter: FC<Pilot> = ({ keys, levers, countermeasures }) => {
  const { scene, nodes, animations } = useFighter();
  const flight = useFlight();
  const fake = useInstance(() => new FakeFlight(), []);
  const attitude = useRef<Group>(null);
  const body = useRef<Group>(null);
  const vapor = useRef<WingVaporHandle>(null);

  useFrame((_state, frameSeconds) => {
    if (!attitude.current || !body.current) return;

    const deltaSeconds = Math.min(frameSeconds, LONGEST_FRAME_SECONDS);

    fake.step(flight, keys.current, levers, deltaSeconds);
    fake.write(flight, vapor.current?.airframe);
    fake.rotate(attitude.current, deltaSeconds);

    // The nose is up off the flight path by the angle of attack
    body.current.rotation.x = fake.input.angleOfAttackRadians;
  });

  return (
    <AfterburnerBatch preset="afterburner" exposure={NIGHT_EXPOSURE}>
      <group ref={attitude}>
        <group ref={body}>
          <primitive object={scene} />
          <Airframe object={scene} animations={animations}>
            <AirframeDefaults>
              <Exhaust />
            </AirframeDefaults>
          </Airframe>
          <WingVapor ref={vapor} sunDirection={SUN} forward={FORWARD}>
            <WingVaporCapture object={scene} filter={airframeOnly} />
            <WingVaporDefaults />
          </WingVapor>
          <Contrails sunDirection={SUN}>
            <ContrailEngine target={nodes.FX_Exhaust_L} />
            <ContrailEngine target={nodes.FX_Exhaust_R} />
          </Contrails>
          {/* At full resolution: a lamp far off is a pixel or two */}
          <Lights exposure={NIGHT_CANDELA_EXPOSURE} pass={null}>
            <FighterLights nodes={nodes} />
          </Lights>
          <Countermeasures
            ref={countermeasures}
            exposure={NIGHT_CANDELA_EXPOSURE}
            sunDirection={SUN}
          />
        </group>
      </group>
    </AfterburnerBatch>
  );
};
