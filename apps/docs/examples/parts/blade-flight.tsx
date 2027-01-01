import type { PilotInput } from "@aeronautic/flight-model";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import {
  type FC,
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from "react";
import type { Vector3Tuple } from "three";
import { Controls, Note, Range, Toggle } from "../shared/controls";
import { FlightStage } from "../shared/flight-stage";
import { useNewFlight } from "../shared/flights";
import { useReadout } from "../shared/readout";
import type { FlownProps } from "./flown-on-runway";
import { Stick } from "./stick";
import { ThrottleRange } from "./throttle-range";

const KNOTS_PER_METER_PER_SECOND = 3600 / 1852;

/** How fast an aircraft goes and how high its model's origin is, in words. */
export const describeFlight = (
  model: FlightModelHandle,
  standingMeters: number,
): string => {
  const knots = model.read("airspeed") * KNOTS_PER_METER_PER_SECOND;
  const height = Math.max(model.read("height") - standingMeters, 0);

  return `${Math.round(knots)} kt · ${height.toFixed(height < 20 ? 1 : 0)} m`;
};

/** What the pilot of either has: the throttle or the lever, and the stick. */
const PilotControls: FC<{
  pilot: RefObject<Partial<PilotInput>>;
  throttleLabel: string;
  volume: number;
  onVolume: (volume: number) => void;
}> = ({ pilot, throttleLabel, volume, onVolume }) => {
  const [isBraking, setIsBraking] = useState(false);

  return (
    <Controls>
      <ThrottleRange pilot={pilot} label={throttleLabel} most={1} />
      <Toggle
        label="brakes"
        value={isBraking}
        onChange={(isOn) => {
          pilot.current.brake = isOn ? 1 : 0;
          setIsBraking(isOn);
        }}
      />
      <Range
        label="volume"
        min={0}
        max={1}
        value={volume}
        onChange={onVolume}
      />
      <Stick pilot={pilot} />
    </Controls>
  );
};

/** The stage of an aircraft flown by its blades: its pilot, and its numbers. */
export const BladeFlight: FC<{
  throttleLabel: string;
  camera: Vector3Tuple;
  target: Vector3Tuple;
  describe: (model: FlightModelHandle) => string;
  children: (flown: FlownProps & { volume: number }) => ReactNode;
}> = ({ throttleLabel, camera, target, describe, children }) => {
  const flight = useNewFlight({});
  const pilot = useRef<Partial<PilotInput>>({ gear: 1, throttle: 0 });
  const model = useRef<FlightModelHandle>(null);
  const line = useRef<HTMLSpanElement>(null);
  const [volume, setVolume] = useState(0.6);

  useReadout(line, () => (model.current ? describe(model.current) : undefined));

  return (
    <FlightStage
      flight={flight}
      camera={camera}
      target={target}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <PilotControls
            pilot={pilot}
            throttleLabel={throttleLabel}
            volume={volume}
            onVolume={setVolume}
          />
          <Note line={line} />
        </>
      }
    >
      {children({ pilot, model, volume })}
    </FlightStage>
  );
};
