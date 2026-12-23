import { useInstance } from "@aeronautic/core/react";
import type { Atmosphere } from "@earthkit/globe";
import {
  getOvercastSkyIlluminance,
  type SunAndSkyIlluminance,
} from "@earthkit/globe/atmosphere";
import { useAtmosphere, useEarthFrame } from "@earthkit/globe/react";
import { type RefObject, useState } from "react";
import { type Object3D, Vector3 } from "three";
import { type AtmosphereLighting, meterLight } from "./atmosphere-meter";

const SECONDS_BETWEEN_READINGS = 0.5;

/** The least the exposure moves by, in stops: below it nobody sees. */
const LEAST_CHANGE_EV = 0.05;

/**
 * Under this the camera opens up for only a share of what is lost, so that dusk
 * is dimmer than the day and night dimmer than dusk, and never less than for
 * the darkest: a night metered all the way down comes out white.
 */
const DUSK_EV100 = 12;
const DUSK_FOLLOWED = 0.6;
const DARKEST_EV100 = 5.5;

const exposedEv100 = (metered: number) =>
  metered > DUSK_EV100
    ? metered
    : Math.max(
        DUSK_EV100 + DUSK_FOLLOWED * (metered - DUSK_EV100),
        DARKEST_EV100,
      );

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
  protected readonly up = new Vector3();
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
    const { sky, ev100 } = meterLight(light, at.normalize().dot(direction));

    return {
      sunDirection: direction.toArray(),
      sun: light.sun.toArray(),
      sky,
      ev100: exposedEv100(ev100),
    };
  }

  /**
   * Adds the moon as earthkit draws it, brightened as an eye used to the dark
   * sees it: `getSunAndSkyIlluminance` leaves it out. Clouds take the moon away
   * as they do the sun, and glow with what they let through.
   * @returns Towards the brighter of the two, the one `light.sun` is left with
   */
  protected addMoonlight(atmosphere: Atmosphere): Vector3 {
    const { at, up, light, moonlight } = this;
    const { nightSky } = atmosphere.context;
    const moonDirection = nightSky.moonDirection.value;
    const { sunOcclusion } = atmosphere;
    const share = nightSky.drawnMoonlightShare;

    // The moon's is the sun's light, from the moon and so much less of it
    atmosphere.illuminance.getSunAndSkyIlluminance(
      at,
      moonDirection,
      moonlight,
    );
    moonlight.sun.multiplyScalar(share);
    moonlight.sky.multiplyScalar(share);

    const height = Math.max(up.copy(at).normalize().dot(moonDirection), 0);

    for (const axis of ["x", "y", "z"] as const) {
      light.sky[axis] += getOvercastSkyIlluminance(
        moonlight.sky[axis],
        moonlight.sun[axis] * height,
        1,
        sunOcclusion,
      );
    }

    moonlight.sun.multiplyScalar(1 - sunOcclusion);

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
