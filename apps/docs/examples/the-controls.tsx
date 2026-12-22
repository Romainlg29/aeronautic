import type { Airframe as AirframeRig } from "@aeronautic/controls";
import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { type FC, type RefObject, useRef, useState } from "react";
import { Controls, FlightRange, Range } from "./shared/controls";
import { Exhaust } from "./shared/exhaust";
import { useFighter } from "./shared/fighter";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

/** On the ground, gear down, at idle. */
const PARKED = { gear: 1, throttle: 0 };

/** What each slider writes: the field of the flight and where it runs. */
const SLIDERS = [
  { field: "roll", label: "stick, roll", min: -1, max: 1 },
  { field: "pitch", label: "stick, pitch", min: -1, max: 1 },
  { field: "yaw", label: "pedals", min: -1, max: 1 },
  { field: "throttle", label: "throttle", min: 0, max: 1.1 },
  { field: "flaps", label: "flaps", min: 0, max: 1 },
  { field: "airbrake", label: "air brake", min: 0, max: 1 },
  { field: "gear", label: "gear", min: 0, max: 1, step: 1, start: 1 },
] as const;

/** The fighter on its wheels, every part driven by the flight. */
const Fighter: FC<{ rig: RefObject<AirframeRig | null> }> = ({ rig }) => {
  const { scene, animations } = useFighter();

  return (
    <>
      <primitive object={scene} />
      <Airframe ref={rig} object={scene} animations={animations}>
        <AirframeDefaults>
          <Exhaust />
        </AirframeDefaults>
      </Airframe>
    </>
  );
};

/** The canopy: no flight knows it, so it is moved by hand, through the rig. */
const Canopy: FC<{ rig: RefObject<AirframeRig | null> }> = ({ rig }) => {
  const [share, setShare] = useState(0);

  return (
    <Range
      label="canopy"
      min={0}
      max={1}
      step={1}
      value={share}
      onChange={(next) => {
        setShare(next);
        rig.current?.setClip("ANIM_Canopy_Open", next);
      }}
    />
  );
};

/** Every moving part of the fighter, on sliders. */
const TheControls: FC = () => {
  const flight = useNewFlight(PARKED);
  const rig = useRef<AirframeRig>(null);

  return (
    <FlightStage
      flight={flight}
      camera={[-14, 6, -12]}
      target={[0, 0, 2]}
      floor={-2.2}
      reflections
      overlay={
        <Controls>
          {SLIDERS.map(({ field, ...slider }) => (
            <FlightRange
              key={field}
              start={0}
              {...slider}
              write={(flown, value) => flown.set({ [field]: value })}
            />
          ))}
          <Canopy rig={rig} />
        </Controls>
      }
    >
      <Fighter rig={rig} />
    </FlightStage>
  );
};

export default TheControls;
