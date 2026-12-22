import { AfterburnerBatch } from "@aeronautic/afterburner/react";
import { Contrails } from "@aeronautic/contrails/react";
import { ControlSurfaces } from "@aeronautic/controls/react";
import { useFlightStore, useInstance } from "@aeronautic/core/react";
import {
  Countermeasures,
  type CountermeasuresHandle,
} from "@aeronautic/countermeasures/react";
import { Lights } from "@aeronautic/lights/react";
import { WingVapor, type WingVaporHandle } from "@aeronautic/wing-vapor/react";
import { useFrame } from "@react-three/fiber";
import { type FC, useRef } from "react";
import type { Group, Vector3Tuple } from "three";
import { Exhaust } from "@/examples/shared/exhaust";
import {
  airframeOnly,
  useEngines,
  useFighter,
  useLamps,
} from "@/examples/shared/fighter";
import { useFiredChaff } from "@/examples/shared/fired-chaff";
import { BLACKBODY_CANDELAS_PER_SQUARE_METER } from "@/examples/shared/skies";
import { FakeFlight } from "./fake-flight";
import type { Pilot } from "./pilot";
import { SUN } from "./skies";

const FORWARD: Vector3Tuple = [0, 0, -1];
const LONGEST_FRAME_SECONDS = 0.1;

// The camera's exposure at night, in a plume's unit and in cd/m²: the sky
// brings each down from there by day
const NIGHT_EXPOSURE = 8;
const PLUMES = { exposure: NIGHT_EXPOSURE };
const LAMPS = {
  exposure: NIGHT_EXPOSURE / BLACKBODY_CANDELAS_PER_SQUARE_METER,
};
const SUNLIT = { sunDirection: SUN };
const FLARES = { ...LAMPS, ...SUNLIT };

/**
 * The fighter, turning in place at the keyboard's rates, with every effect on
 * it reading the flight the keyboard writes.
 */
export const FlyingFighter: FC<Pilot> = ({ keys, levers, flares, chaff }) => {
  const { scene, nodes, animations } = useFighter();
  const engines = useEngines(nodes);
  const lamps = useLamps(nodes);
  const flight = useFlightStore();
  const fake = useInstance(() => new FakeFlight(), []);
  const attitude = useRef<Group>(null);
  const body = useRef<Group>(null);
  const vapor = useRef<WingVaporHandle>(null);
  const countermeasures = useRef<CountermeasuresHandle>(null);

  useFiredChaff(countermeasures, chaff);

  useFrame((_state, frameSeconds) => {
    if (!flight || !attitude.current || !body.current) return;

    const deltaSeconds = Math.min(frameSeconds, LONGEST_FRAME_SECONDS);

    fake.step(flight, keys.current, levers, deltaSeconds);
    fake.write(flight, vapor.current?.airframe);
    fake.rotate(attitude.current, deltaSeconds);

    // The nose is up off the flight path by the angle of attack
    body.current.rotation.x = fake.input.angleOfAttackRadians;
  });

  return (
    <AfterburnerBatch preset="afterburner" profile={PLUMES}>
      <group ref={attitude}>
        <group ref={body}>
          <primitive object={scene} />
          <ControlSurfaces
            object={scene}
            animations={animations}
            exhaust={<Exhaust />}
          />
          <WingVapor
            ref={vapor}
            capture={scene}
            captureFilter={airframeOnly}
            look={SUNLIT}
            forward={FORWARD}
          />
          <Contrails airframe={engines} look={SUNLIT} />
          {/* At full resolution: a lamp far off is a pixel or two */}
          <Lights airframe={lamps} look={LAMPS} pass={null} />
          <Countermeasures ref={countermeasures} look={FLARES} fire={flares} />
        </group>
      </group>
    </AfterburnerBatch>
  );
};
