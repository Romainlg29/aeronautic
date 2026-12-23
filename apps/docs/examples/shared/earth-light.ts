import { useInstance } from "@aeronautic/core/react";
import type { Atmosphere } from "@earthkit/globe";
import type { SunAndSkyIlluminance } from "@earthkit/globe/atmosphere";
import { useAtmosphere, useEarthFrame } from "@earthkit/globe/react";
import { type RefObject, useState } from "react";
import { type Object3D, Vector3 } from "three";
import { type AtmosphereLighting, meterLight } from "./atmosphere-meter";

const SECONDS_BETWEEN_READINGS = 0.5;

/** The least the exposure moves by, in stops: below it nobody sees. */
const LEAST_CHANGE_EV = 0.05;

/**
 * The darkest the camera is exposed for: soon after sunset. A night is
 * thousands of times darker, and metered all the way down it comes out white.
 */
const DARKEST_EV100 = 7;

/** How far under the meter a moonlit night is kept: exposed as a day, it is one. */
const MOONLIT_DARKER_EV = 3;

const createReading = (): SunAndSkyIlluminance => ({
  sun: new Vector3(),
  sky: new Vector3(),
  skyAvailable: false,
});

/** An incident light meter carried by something on earthkit's globe. */
class EarthMeter {
  protected readonly at = new Vector3();
  protected readonly light = createReading();
  protected readonly moonlight = createReading();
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
  read(atmosphere: Atmosphere, object: Object3D): AtmosphereLighting | null {
    const { at, light } = this;

    at.setFromMatrixPosition(object.matrixWorld);
    atmosphere.getSunAndSkyIlluminance(at, light);

    if (!light.skyAvailable) return null;

    // The sky is given under the clouds, the sun as it is over them
    light.sun.multiplyScalar(1 - atmosphere.sunOcclusion);

    const direction = this.addMoonlight(atmosphere);
    const isMoonlit = direction !== atmosphere.sunDirectionECEF;
    const { sky, ev100 } = meterLight(light, at.normalize().dot(direction));

    return {
      sunDirection: direction.toArray(),
      sun: light.sun.toArray(),
      sky,
      ev100: Math.max(
        ev100 + (isMoonlit ? MOONLIT_DARKER_EV : 0),
        DARKEST_EV100,
      ),
    };
  }

  /**
   * Adds the moon as earthkit draws it, brightened as an eye used to the dark
   * sees it: `getSunAndSkyIlluminance` leaves it out.
   * @returns Towards the brighter of the two, the one `light.sun` is left with
   */
  protected addMoonlight(atmosphere: Atmosphere): Vector3 {
    const { at, light, moonlight } = this;
    const { nightSky } = atmosphere.context;
    const moonDirection = nightSky.moonDirection.value;
    const share = nightSky.drawnMoonlightShare * (1 - atmosphere.sunOcclusion);

    // The moon's is the sun's light, from the moon and so much less of it
    atmosphere.illuminance.getSunAndSkyIlluminance(
      at,
      moonDirection,
      moonlight,
    );
    light.sky.addScaledVector(moonlight.sky, share);
    moonlight.sun.multiplyScalar(share);

    if (moonlight.sun.y <= light.sun.y) return atmosphere.sunDirectionECEF;

    light.sun.copy(moonlight.sun);

    return moonDirection;
  }
}

/**
 * The light on something that moves over earthkit's globe, clouds and moon
 * counted, read twice a second and rendered only when it has changed.
 */
export const useEarthLight = (
  object: RefObject<Object3D | null>,
): AtmosphereLighting | null => {
  const atmosphere = useAtmosphere((state) => state.instance);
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
