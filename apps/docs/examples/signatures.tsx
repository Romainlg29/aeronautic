import type { Airframe as AirframeRig } from "@aeronautic/controls";
import { Airframe, AirframeDefaults } from "@aeronautic/controls/react";
import { type FC, useEffect, useRef } from "react";
import {
  SignatureControls,
  type SignatureSettings,
  START_FLIGHT,
  START_SETTINGS,
} from "./parts/signature-controls";
import {
  INFRARED_COLOR,
  RADAR_COLOR,
  type SignatureLines,
  SignatureRanges,
  VISUAL_COLOR,
} from "./parts/signature-ranges";
import { useSettings } from "./shared/controls";
import { Exhaust } from "./shared/exhaust";
import { useFighter } from "./shared/fighter";
import { FlightStage } from "./shared/flight-stage";
import { useNewFlight } from "./shared/flights";

/** The rings under the ranges, 10 km apart. */
const RINGS = 6;
const RINGS_KILOMETERS = 60;

/** The fighter in the air, its weapon bay shut or open. */
const Fighter: FC<{ isBayOpen: boolean }> = ({ isBayOpen }) => {
  const { scene, animations } = useFighter();
  const rig = useRef<AirframeRig>(null);

  useEffect(() => {
    rig.current?.setClip("ANIM_Bay_Open", isBayOpen ? 1 : 0);
  }, [isBayOpen]);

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

/** What the camera sees of it, a line each in its range's colour. */
const Readout: FC<{ lines: SignatureLines }> = ({ lines }) => (
  <span className="example-note">
    <span ref={lines.side} />
    <br />
    <span ref={lines.radar} style={{ color: RADAR_COLOR }} />
    <br />
    <span ref={lines.infrared} style={{ color: INFRARED_COLOR }} />
    <br />
    <span ref={lines.visual} style={{ color: VISUAL_COLOR }} />
  </span>
);

/** From how far a radar, a seeker and the eye find the fighter, all round. */
const Signatures: FC = () => {
  const flight = useNewFlight(START_FLIGHT);
  const [settings, change] = useSettings<SignatureSettings>(START_SETTINGS);
  const lines: SignatureLines = {
    side: useRef<HTMLSpanElement>(null),
    radar: useRef<HTMLSpanElement>(null),
    infrared: useRef<HTMLSpanElement>(null),
    visual: useRef<HTMLSpanElement>(null),
  };

  return (
    <FlightStage
      flight={flight}
      camera={[-46, 34, -58]}
      target={[0, 0, 4]}
      floor={null}
      reflections
      overlay={
        <>
          <SignatureControls settings={settings} change={change} />
          <Readout lines={lines} />
        </>
      }
    >
      <polarGridHelper
        args={[RINGS_KILOMETERS, 12, RINGS, 96, "#26304a", "#26304a"]}
      />
      <Fighter isBayOpen={settings.state === "bay open"} />
      <SignatureRanges settings={settings} lines={lines} />
    </FlightStage>
  );
};

export default Signatures;
