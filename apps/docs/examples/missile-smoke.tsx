import {
  MissileSmoke,
  type MissileSmokeHandle,
} from "@aeronautic/contrails/react";
import { type FC, useRef, useState } from "react";
import { MissileControls, START_SETTINGS } from "./parts/missile-controls";
import { LaunchedMissile } from "./parts/launched-missile";
import { Note, useSettings } from "./shared/controls";
import { useReadout, written } from "./shared/readout";
import { Stage } from "./shared/stage";

/** What the last motor's smoke is made of, in words. */
const describe = ({ state, trails }: MissileSmokeHandle) => {
  const air = written.celsius(state.air.temperatureKelvin);
  const last = trails.at(-1);

  if (!last) return `${air} · no smoke in the air`;

  const water = last.condenses
    ? "the exhaust's water freezes into a contrail"
    : "too warm for the exhaust's water to condense";

  return `${air}, ${water} · ${state.trails} in the air, ${state.burning} burning`;
};

/** Missiles launched past the camera, and the smoke they leave. */
const MissileSmokeExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const [missiles, setMissiles] = useState<readonly number[]>([0]);
  const launched = useRef(0);
  const smoke = useRef<MissileSmokeHandle>(null);
  const line = useRef<HTMLSpanElement>(null);
  const { propellant, altitudeMeters, relativeHumidity } = settings;

  const launch = () => {
    const id = ++launched.current;

    setMissiles((flying) => [...flying, id]);
  };

  useReadout(line, () => (smoke.current ? describe(smoke.current) : undefined));

  return (
    <Stage
      camera={[0, 0, 12]}
      target={[0, 1, -20]}
      fov={55}
      floor={null}
      daylight
      overlay={
        <>
          <MissileControls
            settings={settings}
            change={change}
            launch={launch}
          />
          <Note line={line} />
        </>
      }
    >
      {/* Round every missile: one gone from the tree leaves its smoke */}
      <MissileSmoke
        ref={smoke}
        altitudeMeters={altitudeMeters}
        relativeHumidity={relativeHumidity}
        sunDirection={[-5, 10, 5]}
      >
        {missiles.map((id) => (
          <LaunchedMissile
            key={id}
            propellant={propellant}
            onGone={() =>
              setMissiles((flying) => flying.filter((other) => other !== id))
            }
          />
        ))}
      </MissileSmoke>
    </Stage>
  );
};

export default MissileSmokeExample;
