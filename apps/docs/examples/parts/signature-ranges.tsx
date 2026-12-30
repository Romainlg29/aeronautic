import { useFlight, useInstance } from "@aeronautic/core/react";
import { useFrame, useThree } from "@react-three/fiber";
import type { FC, RefObject } from "react";
import { MathUtils, Vector3 } from "three";
import { useFighterSignatures } from "../shared/fighter-signatures";
import { useReadout } from "../shared/readout";
import { FighterSightings } from "./fighter-sightings";
import { RangeOutline } from "./range-outline";
import type { SignatureSettings } from "./signature-controls";

export const RADAR_COLOR = "#5cb3ff";
export const INFRARED_COLOR = "#ff8a4c";

/** One a degree, the last over the first. */
const POINTS = 361;

const toward = new Vector3();

const signed = (degrees: number) =>
  `${Math.abs(degrees).toFixed(0)}° ${degrees < 0 ? "below" : "above"}`;

/** Where the camera looks from, in words. The aircraft's nose is at -Z. */
const describeSide = ({ x, y, z }: Vector3) => {
  const offNose = MathUtils.radToDeg(Math.atan2(Math.abs(x), -z));
  const above = MathUtils.radToDeg(Math.atan2(y, Math.hypot(x, z)));

  return `From here, ${offNose.toFixed(0)}° off the nose and ${signed(above)}`;
};

export type SignatureLines = {
  side: RefObject<HTMLSpanElement | null>;
  radar: RefObject<HTMLSpanElement | null>;
  infrared: RefObject<HTMLSpanElement | null>;
};

/**
 * How far away a radar and an infrared seeker find the fighter, all round it: a
 * metre of the scene is a kilometre. The lines say it from where the camera is.
 */
export const SignatureRanges: FC<{
  settings: SignatureSettings;
  lines: SignatureLines;
}> = ({ settings: { state, seeker }, lines }) => {
  const flight = useFlight();
  const camera = useThree((three) => three.camera);
  const signatures = useFighterSignatures();
  const sightings = useInstance(
    () => new FighterSightings(signatures, state, seeker, flight.values),
    [signatures, state, seeker, flight],
  );
  const radar = useInstance(() => new RangeOutline(POINTS, RADAR_COLOR), []);
  const infrared = useInstance(
    () => new RangeOutline(POINTS, INFRARED_COLOR),
    [],
  );

  useFrame(() => {
    sightings.heat(flight.values);

    for (let degrees = 0; degrees < POINTS; degrees++) {
      const angle = degrees * MathUtils.DEG2RAD;
      const right = Math.sin(angle);
      const aft = -Math.cos(angle);

      sightings.look(toward.set(right, 0, aft));

      const { radarKilometers, infraredKilometers } = sightings;

      radar.setPoint(degrees, right * radarKilometers, aft * radarKilometers);
      infrared.setPoint(
        degrees,
        right * infraredKilometers,
        aft * infraredKilometers,
      );
    }

    radar.update();
    infrared.update();
  });

  useReadout(lines.side, () => describeSide(camera.position));

  useReadout(lines.radar, () => {
    sightings.look(camera.position);

    const { squareMeters } = sightings.radarLook;

    return (
      `Radar: ${squareMeters.toPrecision(2)} m², ` +
      `found at ${sightings.radarKilometers.toFixed(1)} km`
    );
  });

  useReadout(lines.infrared, () => {
    sightings.look(camera.position);

    const { wattsPerSteradian } = sightings.infraredLook;

    return (
      `Infrared: ${wattsPerSteradian.toFixed(0)} W/sr, ` +
      `found at ${sightings.infraredKilometers.toFixed(1)} km`
    );
  });

  return (
    <>
      <primitive object={radar.fill} />
      <primitive object={radar.line} />
      <primitive object={infrared.fill} />
      <primitive object={infrared.line} />
    </>
  );
};
