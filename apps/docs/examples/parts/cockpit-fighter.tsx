import { Airframe } from "@aeronautic/controls/react";
import { degreesToRadians } from "@aeronautic/core";
import { useInstance } from "@aeronautic/core/react";
import type { PilotInput } from "@aeronautic/flight-model";
import { FlightModel } from "@aeronautic/flight-model/react";
import { Hud } from "@aeronautic/hud/react";
import type { FC, RefObject } from "react";
import { Object3D, type Vector3Tuple } from "three";
import { useFighter } from "../shared/fighter";
import { useAircraft } from "../shared/flown-aircraft";
import { DAY_LUMINANCE_EXPOSURE } from "../shared/skies";
import type { CockpitSettings } from "./cockpit-controls";
import { FlownGround } from "./flown-ground";
import { LOOKS } from "./hud-looks";
import { usePilotCamera } from "./pilot-camera";
import { STARTS } from "./starts";

/** The model's own mark for the pilot's eye, `VR_Eye_C`. */
const EYE: Vector3Tuple = [0, 1, -3.74];

/** The glass as the HUD has it by default, leant back over the panel. */
const GLASS: { at: Vector3Tuple; tilt: Vector3Tuple; size: Vector3Tuple } = {
  at: [0, -0.026, -0.299],
  tilt: [degreesToRadians(35), 0, 0],
  size: [0.16, 0.16, 0.003],
};
const RAILS = [-0.081, 0.081];

/** The combiner: a clear pane in two rails. The HUD draws only its light. */
const Combiner: FC<{ round: boolean }> = ({ round }) => (
  <group position={GLASS.at} rotation={GLASS.tilt}>
    <mesh>
      {round ? (
        <circleGeometry args={[GLASS.size[0] / 2, 48]} />
      ) : (
        <boxGeometry args={GLASS.size} />
      )}
      <meshBasicMaterial color="#8fd0b0" opacity={0.05} transparent />
    </mesh>
    {RAILS.map((x) => (
      <mesh key={x} position={[x, -0.015, 0]}>
        <boxGeometry args={[0.002, 0.19, 0.008]} />
        <meshStandardMaterial color="#15181c" roughness={0.7} />
      </mesh>
    ))}
  </group>
);

type CockpitFighterProps = CockpitSettings & {
  /** What the pilot does, read each step */
  pilot: RefObject<Partial<PilotInput>>;
};

/** The fighter, flying itself, from the pilot's seat. */
export const CockpitFighter: FC<CockpitFighterProps> = ({
  pilot,
  start,
  units,
  look,
  brightness,
}) => {
  const { scene, animations } = useFighter();
  const { aircraft } = useAircraft(scene, true);
  const { symbols, settings, isRound = false } = LOOKS[look];
  const eye = useInstance(() => new Object3D(), []);

  usePilotCamera(eye);

  return (
    <>
      <FlightModel
        key={start}
        aircraft={aircraft}
        initialPlacement={STARTS[start].place}
        input={() => pilot.current}
      >
        <primitive object={scene} />
        <Airframe object={scene} animations={animations} />
        <group position={EYE}>
          <primitive object={eye} />
          <Combiner round={isRound} />
          <Hud
            exposure={DAY_LUMINANCE_EXPOSURE}
            luminanceCandelasPerSquareMeter={brightness}
            units={units}
            {...settings}
          >
            {symbols}
          </Hud>
        </group>
      </FlightModel>
      <FlownGround of={eye} />
    </>
  );
};
