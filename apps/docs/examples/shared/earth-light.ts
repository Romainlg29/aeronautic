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
import { beamLostInDeck, openShareAt, radianceInsideDeck } from "./storm-deck";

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

const AXES = ["x", "y", "z"] as const;

/** The green of what a sunlit cloud would show, to compare two readings by. */
const brightnessOf = ({ sun, sky }: AtmosphereLighting) =>
  sky[1] + sun[1] / (2 * Math.PI);

/** Whether two readings differ enough to render the effects again. */
const hasChanged = (last: AtmosphereLighting, next: AtmosphereLighting) =>
  Math.abs(last.ev100 - next.ev100) >= LEAST_CHANGE_EV ||
  Math.abs(brightnessOf(next) - brightnessOf(last)) >
    LEAST_CHANGE_EV * brightnessOf(last);

/** An incident light meter carried by something on earthkit's globe. */
class EarthMeter {
  protected readonly at = new Vector3();
  protected readonly up = new Vector3();

  /** The sun's light and the moon's, each with its sky, over the clouds */
  protected readonly sunlight = createReading();
  protected readonly moonlight = createReading();
  protected readonly under = createReading();
  protected readonly here = createReading();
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
    const { at, up, under, here } = this;
    const { sunOcclusion, overcastTopMeters } = atmosphere;

    at.setFromMatrixPosition(object.matrixWorld);
    up.copy(at).normalize();
    this.readOverClouds(atmosphere);

    if (!this.sunlight.skyAvailable) return null;

    const height = getHeightAboveEllipsoidMeters(at);
    const open = openShareAt(weather, overcastTopMeters, height);
    const beamLost = beamLostInDeck(weather, height) * (1 - open);
    const inside = radianceInsideDeck(weather, height) * (1 - open);

    // The camera stays exposed for under the clouds, where it is darkest
    const direction = this.putUnderClouds(atmosphere, sunOcclusion, under);
    const { ev100 } = meterLight(under, up.dot(direction));

    this.putUnderClouds(atmosphere, sunOcclusion * (1 - open), here);
    here.sun.multiplyScalar(1 - beamLost);

    const { sky } = meterLight(here, up.dot(direction));

    return {
      sunDirection: direction.toArray(),
      sun: here.sun.toArray(),
      sky: [
        Math.max(sky[0], this.fallingOnTop("x", atmosphere) * inside),
        Math.max(sky[1], this.fallingOnTop("y", atmosphere) * inside),
        Math.max(sky[2], this.fallingOnTop("z", atmosphere) * inside),
      ],
      ev100: exposedEv100(ev100),
    };
  }

  /**
   * Reads the sun and the moon as they are over the clouds, the moon as
   * earthkit draws it, brightened as an eye used to the dark sees it:
   * `atmosphere.getSunAndSkyIlluminance` leaves it out.
   */
  protected readOverClouds({
    illuminance,
    context: { nightSky },
    sunDirectionECEF,
  }: Atmosphere) {
    const { at, sunlight, moonlight } = this;
    const share = nightSky.drawnMoonlightShare;

    illuminance.getSunAndSkyIlluminance(at, sunDirectionECEF, sunlight);

    // The moon's is the sun's light, from the moon and so much less of it
    illuminance.getSunAndSkyIlluminance(
      at,
      nightSky.moonDirection.value,
      moonlight,
    );
    moonlight.sun.multiplyScalar(share);
    moonlight.sky.multiplyScalar(share);
  }

  protected heightOf(direction: Vector3) {
    return Math.max(this.up.dot(direction), 0);
  }

  /** What falls on the clouds' tops, which lights them inside. */
  protected fallingOnTop(
    axis: (typeof AXES)[number],
    { sunDirectionECEF, context }: Atmosphere,
  ) {
    const { sunlight, moonlight } = this;
    const moonDirection = context.nightSky.moonDirection.value;

    return (
      sunlight.sky[axis] +
      sunlight.sun[axis] * this.heightOf(sunDirectionECEF) +
      moonlight.sky[axis] +
      moonlight.sun[axis] * this.heightOf(moonDirection)
    );
  }

  /**
   * Writes what is left of the light under clouds that hide so much of the sky:
   * they take the sun and the moon away, and glow with what they let through.
   * @returns Towards the brighter of the two, the one `target.sun` is left with
   */
  protected putUnderClouds(
    { sunDirectionECEF, context }: Atmosphere,
    occlusion: number,
    target: SunAndSkyIlluminance,
  ): Vector3 {
    const { sunlight, moonlight } = this;
    const moonDirection = context.nightSky.moonDirection.value;
    const isMoonlit = moonlight.sun.y > sunlight.sun.y;

    for (const axis of AXES) {
      target.sky[axis] = getOvercastSkyIlluminance(
        sunlight.sky[axis] + moonlight.sky[axis],
        sunlight.sun[axis] * this.heightOf(sunDirectionECEF) +
          moonlight.sun[axis] * this.heightOf(moonDirection),
        1,
        occlusion,
      );
    }

    target.sun
      .copy(isMoonlit ? moonlight.sun : sunlight.sun)
      .multiplyScalar(1 - occlusion);

    return isMoonlit ? moonDirection : sunDirectionECEF;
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
