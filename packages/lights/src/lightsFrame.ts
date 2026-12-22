import type { SpotLight } from "three";
import type { Lights } from "./Lights";
import { readSource } from "./conditions";
import { flashFilmed, flashSeen } from "./flash";
import { navigationIntensity } from "./navigation";
import type { PlacedBeam, Renderer } from "./placed";
import { GEAR_DOWN, placeAxes, placeBeam } from "./placement";

/** The middle of each position light's own angle, from dead ahead */
const MIDDLE_DEGREES = { left: 55, right: -55, aft: 180 } as const;

/** @hot */
const stepClock = (lights: Lights) => {
  const now = performance.now();
  const last = lights._lastMilliseconds;
  const delta = last >= 0 ? ((now - last) / 1000) * lights.timeScale : 0;

  lights._lastMilliseconds = now;
  lights._deltaSeconds = delta;
  lights._timeSeconds += delta;
};

/**
 * How bright each flash is now, and three's lights with it.
 * @param lights Whose they are
 * @hot
 */
const stepFlashes = (lights: Lights) => {
  const { pulse, flashesPerMinute, effectiveCandelas } = lights._anticollision;
  const { perception, exposure } = lights._look;
  const period = 60 / Math.max(flashesPerMinute, 1e-3);

  for (const light of lights._flashLights) {
    const time = lights._timeSeconds - light.phaseSeconds;

    if (!lights._switches.anticollision) light.level = 0;
    else if (perception === "eye") light.level = flashSeen(pulse, period, time);
    else {
      light.level = flashFilmed(
        pulse,
        period,
        time,
        Math.max(lights._deltaSeconds, 1e-3),
      );
    }

    if (light.point) {
      light.point.intensity = effectiveCandelas * light.level * exposure;
    }
  }
};

/**
 * Three's position lights: each lights what is round it by its intensity at
 * the middle of its own angle.
 * @param lights Whose they are
 * @hot
 */
const stepNavigation = (lights: Lights) => {
  const on = lights._switches.navigation;

  for (const { point, side } of lights._navigationLights) {
    if (!point) continue;

    point.intensity = on
      ? navigationIntensity(side, MIDDLE_DEGREES[side], 0, lights._navigation) *
        lights._look.exposure
      : 0;
  }
};

/** @hot */
const stepBeam = (lights: Lights, beam: PlacedBeam) => {
  const spot = beam.point as SpotLight | null;

  beam.on =
    lights._switches[beam.switch] &&
    (!beam.onGear || lights._gear >= GEAR_DOWN);
  beam.mesh.visible = beam.on;

  const peak = beam.on ? beam.lamp.peakCandelas * lights._look.exposure : 0;

  beam.uniforms.intensity.value.fromArray(beam.color).multiplyScalar(peak);

  if (!spot) return;

  spot.intensity = peak;

  // Its pattern laid level with the wings
  placeBeam(lights, beam);
  spot.shadow.camera.up.copy(beam.up);
};

/**
 * The clock and everything that follows it, once a frame however many
 * cameras draw the lights.
 * @param lights Whose it is
 * @param renderer The renderer
 * @hot
 * @internal
 */
export const tick = (lights: Lights, renderer: Renderer) => {
  if (renderer.info.frame === lights._frameNumber) return;

  lights._frameNumber = renderer.info.frame;
  readSource(lights);
  stepClock(lights);
  placeAxes(lights);
  stepFlashes(lights);
  stepNavigation(lights);

  for (const beam of lights._beamLights) stepBeam(lights, beam);
};
