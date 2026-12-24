import { useInstance } from "@aeronautic/core/react";
import type { Atmosphere } from "@earthkit/globe";
import {
  getOvercastSkyIlluminance,
  type SunAndSkyIlluminance,
} from "@earthkit/globe/atmosphere";
import { getHeightAboveEllipsoidMeters } from "@earthkit/globe/nodes";
import { useAtmosphere, useEarthFrame } from "@earthkit/globe/react";
import type { WeatherState } from "@earthkit/weather";
import { useWeather } from "@earthkit/weather/react";
import { type RefObject, useState } from "react";
import { type Object3D, Vector3 } from "three";
import { type AtmosphereLighting, meterLight } from "./atmosphere-meter";
import { radianceInsideDeck } from "./storm-deck";

const SECONDS_BETWEEN_READINGS = 0.5;

/** The least the exposure or the light moves by, in stops: below it nobody sees. */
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

/** Whether two readings differ enough to render the effects again. */
const hasChanged = (last: AtmosphereLighting, next: AtmosphereLighting) =>
  Math.abs(last.ev100 - next.ev100) >= LEAST_CHANGE_EV ||
  Math.abs(next.sky[1] - last.sky[1]) > LEAST_CHANGE_EV * last.sky[1];

/** An incident light meter carried by something on earthkit's globe. */
class EarthMeter {
  protected readonly at = new Vector3();
  protected readonly light = createReading();
  protected readonly moonlight = createReading();
  protected readonly up = new Vector3();

  /** What falls on the clouds' tops, which lights them inside */
  protected readonly onTop = new Vector3();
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
    atmosphere: Atmosphere,
    weather: WeatherState,
    object: Object3D,
  ): AtmosphereLighting | null {
    const { at, up, light, onTop } = this;

    at.setFromMatrixPosition(object.matrixWorld);
    up.copy(at).normalize();
    onTop.set(0, 0, 0);
    atmosphere.illuminance.getSunAndSkyIlluminance(
      at,
      atmosphere.sunDirectionECEF,
      light,
    );

    if (!light.skyAvailable) return null;

    this.putUnderClouds(light, atmosphere.sunDirectionECEF, atmosphere);

    const direction = this.addMoonlight(atmosphere);
    const { sky, ev100 } = meterLight(light, up.dot(direction));
    const inside = radianceInsideDeck(
      weather,
      getHeightAboveEllipsoidMeters(at),
    );

    return {
      sunDirection: direction.toArray(),
      sun: light.sun.toArray(),
      // The camera stays exposed for under the deck, where it is darkest
      sky: [
        Math.max(sky[0], onTop.x * inside),
        Math.max(sky[1], onTop.y * inside),
        Math.max(sky[2], onTop.z * inside),
      ],
      ev100: exposedEv100(ev100),
    };
  }

  /**
   * Turns a clear sky's light into what is left of it under the clouds: they
   * take the sun or the moon away, and glow with what they let through.
   */
  protected putUnderClouds(
    reading: SunAndSkyIlluminance,
    direction: Vector3,
    { sunOcclusion }: Atmosphere,
  ) {
    const { sun, sky } = reading;
    const height = Math.max(this.up.dot(direction), 0);

    this.onTop.add(sky).addScaledVector(sun, height);

    for (const axis of ["x", "y", "z"] as const) {
      sky[axis] = getOvercastSkyIlluminance(
        sky[axis],
        sun[axis] * height,
        1,
        sunOcclusion,
      );
    }

    sun.multiplyScalar(1 - sunOcclusion);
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
    const share = nightSky.drawnMoonlightShare;

    // The moon's is the sun's light, from the moon and so much less of it
    atmosphere.illuminance.getSunAndSkyIlluminance(
      at,
      moonDirection,
      moonlight,
    );
    moonlight.sun.multiplyScalar(share);
    moonlight.sky.multiplyScalar(share);
    this.putUnderClouds(moonlight, moonDirection, atmosphere);
    light.sky.add(moonlight.sky);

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
  const weather = useWeather();
  const meter = useInstance(() => new EarthMeter(), []);
  const [lighting, setLighting] = useState<AtmosphereLighting | null>(null);

  useEarthFrame((_earth, deltaSeconds) => {
    if (!atmosphere || !object.current || !meter.isDue(deltaSeconds)) return;

    const next = meter.read(atmosphere, weather.state, object.current);

    if (!next) return;

    setLighting((last) => (last && !hasChanged(last, next) ? last : next));
  });

  return lighting;
};
