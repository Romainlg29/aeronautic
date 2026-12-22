import { useInstance } from "@aeronautic/core/react";
import {
  WingVapor,
  WingVaporCapture,
  WingVaporDefaults,
  type WingVaporHandle,
} from "@aeronautic/wing-vapor/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useRef } from "react";
import type { Group, Vector3Tuple } from "three";
import { buildDesign, disposeDesign } from "./parts/build-design";
import { type DesignName, DESIGNS } from "./parts/designs";
import { Choice, Controls, Note, Range, useSettings } from "./shared/controls";
import { pull, useSummerFlight } from "./shared/pull";
import { useReadout, written } from "./shared/readout";
import { Stage } from "./shared/stage";

// Any aircraft, measured from its own geometry: `<WingVaporCapture>` takes six
// depth views of it, and the vapour flies the shape they show, station by station

const SUN_DIRECTION: Vector3Tuple = [5, 10, 5];
const FORWARD: Vector3Tuple = [0, 0, -1];

/** A light airframe: what the load factor is pulled against. */
const LIGHT_KILOGRAMS = 12_000;

const FLIGHTS = {
  pull: { label: "Pull: 5 g at Mach 0.55", mach: 0.55, loadFactor: 5 },
  transonic: {
    label: "Transonic: 2 g at Mach 0.96",
    mach: 0.96,
    loadFactor: 2,
  },
};

type Settings = {
  design: DesignName;
  flight: keyof typeof FLIGHTS;
  humidity: number;
};

const START: Settings = {
  design: "doubleDelta",
  flight: "pull",
  humidity: 0.9,
};

/** One aircraft in a pull, pitched up by its angle of attack. */
const Aircraft: FC<{
  settings: Settings;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ settings, line }) => {
  const { design, humidity } = settings;
  const model = useInstance(
    () => buildDesign(DESIGNS[design]),
    [design],
    disposeDesign,
  );
  const body = useRef<Group>(null);
  const vapor = useRef<WingVaporHandle>(null);
  const flight = useSummerFlight(humidity);

  useFrame(() => {
    if (!vapor.current || !body.current) return;

    const { mach, loadFactor } = FLIGHTS[settings.flight];

    body.current.rotation.x = pull(
      flight,
      vapor.current.airframe,
      mach,
      loadFactor,
    );
  });

  useReadout(line, () => {
    const measured = vapor.current?.airframe;

    if (!measured || !body.current) return;

    return (
      `measured: span ${measured.spanMeters.toFixed(1)} m · ` +
      `sweep ${written.degrees(measured.leadingEdgeSweepRadians)} · ` +
      `root chord ${measured.rootChordMeters.toFixed(1)} m · ` +
      `α ${written.degrees(body.current.rotation.x)}`
    );
  });

  return (
    <group ref={body}>
      <primitive object={model} />
      <WingVapor
        ref={vapor}
        flight={flight}
        massKilograms={LIGHT_KILOGRAMS}
        sunDirection={SUN_DIRECTION}
        forward={FORWARD}
      >
        <WingVaporCapture object={model} />
        <WingVaporDefaults />
      </WingVapor>
    </group>
  );
};

/** Wing vapour on aircraft measured from their own geometry. */
const AnyShape: FC = () => {
  const [settings, change] = useSettings(START);
  const line = useRef<HTMLSpanElement>(null);

  return (
    <Stage
      camera={[-14, 12, 24]}
      target={[0, 0, 3]}
      floor={null}
      daylight
      overlay={
        <>
          <Controls>
            <Choice
              label="aircraft"
              table={DESIGNS}
              value={settings.design}
              onChange={(design) => change({ design })}
            />
            <Choice
              label="flight"
              table={FLIGHTS}
              value={settings.flight}
              onChange={(flight) => change({ flight })}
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
      <Aircraft settings={settings} line={line} />
    </Stage>
  );
};

export default AnyShape;
