import { useInstance } from "@aeronautic/core/react";
import type { SunAndSkyIlluminance } from "@earthkit/globe/atmosphere";
import { useAtmosphere, useEarthFrame } from "@earthkit/globe/react";
import { type RefObject, useState } from "react";
import { type Object3D, Vector3 } from "three";
import { type AtmosphereLighting, meterLight } from "./atmosphere-meter";

const SECONDS_BETWEEN_READINGS = 0.5;

/** The least the exposure moves by, in stops: below it nobody sees. */
const LEAST_CHANGE_EV = 0.05;

/** An incident light meter carried by something on earthkit's globe. */
class EarthMeter {
  protected readonly at = new Vector3();
  protected readonly light: SunAndSkyIlluminance = {
    sun: new Vector3(),
    sky: new Vector3(),
    skyAvailable: false,
  };
  protected secondsSince = Infinity;

  /**
   * Whether it is time to read again.
   * @hot
   */
  isDue(deltaSeconds: number) {
    this.secondsSince += deltaSeconds;

    if (this.secondsSince < SECONDS_BETWEEN_READINGS) return false;

    this.secondsSince = 0;

    return true;
  }

  /** @returns The light there, or null until the sky's is known */
  read(
    atmosphere: NonNullable<ReturnType<typeof useAtmosphereOrNull>>,
    object: Object3D,
  ): AtmosphereLighting | null {
    const { at, light } = this;

    at.setFromMatrixPosition(object.matrixWorld);
    atmosphere.getSunAndSkyIlluminance(at, light);

    if (!light.skyAvailable) return null;

    // The sky is given under the clouds, the sun as it is over them
    light.sun.multiplyScalar(1 - atmosphere.sunOcclusion);

    const sun = atmosphere.sunDirectionECEF;

    return {
      sunDirection: [sun.x, sun.y, sun.z],
      sun: light.sun.toArray(),
      ...meterLight(light, at.normalize().dot(sun)),
    };
  }
}

const useAtmosphereOrNull = () => useAtmosphere((state) => state.instance);

/**
 * The light on something that moves over earthkit's globe, clouds counted, read
 * twice a second and rendered only when it has changed.
 */
export const useEarthLight = (
  object: RefObject<Object3D | null>,
): AtmosphereLighting | null => {
  const atmosphere = useAtmosphereOrNull();
  const meter = useInstance(() => new EarthMeter(), []);
  const [lighting, setLighting] = useState<AtmosphereLighting | null>(null);

  useEarthFrame((_earth, deltaSeconds) => {
    if (!atmosphere || !object.current || !meter.isDue(deltaSeconds)) return;

    const next = meter.read(atmosphere, object.current);

    if (!next) return;

    setLighting((last) =>
      last && Math.abs(last.ev100 - next.ev100) < LEAST_CHANGE_EV ? last : next,
    );
  });

  return lighting;
};
