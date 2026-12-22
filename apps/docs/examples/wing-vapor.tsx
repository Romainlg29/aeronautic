import { degreesToRadians } from "@aeronautic/core";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
  type WingVaporHandle,
} from "@aeronautic/wing-vapor/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useRef } from "react";
import type { Group, Vector3Tuple } from "three";
import { Choice, Controls, Note, Range, useSettings } from "./shared/controls";
import { airframeOnly, useFlyingFighter } from "./shared/fighter";
import { pull, useSummerFlight } from "./shared/pull";
import { useReadout, written } from "./shared/readout";
import { Stage } from "./shared/stage";

const SUN_DIRECTION: Vector3Tuple = [5, 10, 5];
const FORWARD: Vector3Tuple = [0, 0, -1];

/** Ways to make a wing fog, each a different part of the physics. */
const SCENARIOS = {
  pull: {
    label: "Hard pull: 7 g at Mach 0.5",
    mach: 0.5,
    loadFactor: 7,
    humidity: 0.9,
    rollDegreesPerSecond: 0,
  },
  roll: {
    label: "Rolling pull: 5 g at Mach 0.5, rolling",
    mach: 0.5,
    loadFactor: 5,
    humidity: 0.9,
    rollDegreesPerSecond: 240,
  },
  alpha: {
    label: "High alpha: 4 g at Mach 0.4",
    mach: 0.4,
    loadFactor: 4,
    humidity: 0.9,
    rollDegreesPerSecond: 0,
  },
  transonic: {
    label: "Transonic pass: 2 g at Mach 0.97",
    mach: 0.97,
    loadFactor: 2,
    humidity: 0.8,
    rollDegreesPerSecond: 0,
  },
  shock: {
    label: "Shock on the wing: 5 g at Mach 0.93",
    mach: 0.93,
    loadFactor: 5,
    humidity: 0.6,
    rollDegreesPerSecond: 0,
  },
};

type Settings = { scenario: keyof typeof SCENARIOS; humidity: number };

const START: Settings = { scenario: "pull", humidity: 0.9 };

/** The fighter, nose up by its angle of attack so it flies level. */
const Fighter: FC<{
  settings: Settings;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ settings: { scenario, humidity }, line }) => {
  const { scene } = useFlyingFighter();
  const roll = useRef<Group>(null);
  const body = useRef<Group>(null);
  const vapor = useRef<WingVaporHandle>(null);
  const flight = useSummerFlight(humidity);

  useFrame(({ elapsed }, deltaSeconds) => {
    if (!vapor.current || !body.current || !roll.current) return;

    const { mach, loadFactor, rollDegreesPerSecond } = SCENARIOS[scenario];

    // Breathing a little round the asked-for load, as a real pull does
    const breath = 1 + 0.04 * Math.sin(elapsed * 0.9);

    body.current.rotation.x = pull(
      flight,
      vapor.current.airframe,
      mach,
      loadFactor * breath,
    );

    // About the flight path: the trails, laid in the air, corkscrew behind
    roll.current.rotation.z +=
      degreesToRadians(rollDegreesPerSecond) * deltaSeconds;
  });

  useReadout(line, () => {
    if (!vapor.current || !body.current) return;

    const { mach, loadFactor } = vapor.current.state.flight;
    const spread =
      flight.values.temperatureKelvin - flight.values.dewPointKelvin;

    return (
      `Mach ${mach.toFixed(2)} · ${loadFactor.toFixed(1)} g · ` +
      `α ${written.degrees(body.current.rotation.x)} · ` +
      `dew point ${spread.toFixed(1)} K below the air`
    );
  });

  return (
    <group ref={roll}>
      <group ref={body}>
        <primitive object={scene} />
        <WingVapor
          ref={vapor}
          flight={flight}
          sunDirection={SUN_DIRECTION}
          forward={FORWARD}
        >
          {/* Its wing and body, measured off the model by six depth views */}
          <WingVaporCapture object={scene} filter={airframeOnly} />
          <WingVaporDefaults />
        </WingVapor>
      </group>
    </group>
  );
};

/** Wing vapour on the docs' fighter, in five flight conditions. */
const WingVaporExample: FC = () => {
  const [settings, change] = useSettings(START);
  const line = useRef<HTMLSpanElement>(null);

  return (
    <Stage
      camera={[-20, 9, -14]}
      target={[0, 0, 4]}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <Controls>
            <Choice
              label="flight"
              table={SCENARIOS}
              value={settings.scenario}
              onChange={(scenario) =>
                change({ scenario, humidity: SCENARIOS[scenario].humidity })
              }
            />
            <Range
              label="humidity"
              reading={written.percent(settings.humidity)}
              min={0.3}
              max={1}
              value={settings.humidity}
              onChange={(humidity) => change({ humidity })}
            />
          </Controls>
          <Note line={line} />
        </>
      }
    >
      <Fighter settings={settings} line={line} />
    </Stage>
  );
};

export default WingVaporExample;
