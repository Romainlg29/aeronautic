import { Fn, instancedArray, uniform, vec4 } from "three/tsl";
import { Vector3, type Vector3Tuple, type WebGPURenderer } from "three/webgpu";
import { LUMINANCE_SCALE, meteredEv100, PARAMETERS } from "./atmosphere-units";
import { splitScalarIlluminance } from "./takram-nodes";

/**
 * The light at the aircraft, as the atmosphere works it out for the frame.
 * Linear RGB in the atmosphere's units.
 */
export type AtmosphereLighting = {
  /** Towards the sun, in world space */
  sunDirection: Vector3Tuple;

  /** The sun's illuminance on a surface facing it, through the air above */
  sun: Vector3Tuple;

  /** The sky's mean radiance all round: the dome, and the sunlit ground */
  sky: Vector3Tuple;

  /** What an incident light meter there reads, in EV at ISO 100 */
  ev100: number;
};

/** The ground's albedo as takram's model has it, lighting it from below. */
const GROUND_ALBEDO = PARAMETERS.groundAlbedo.x;

/**
 * Reads the sunlight and the skylight at a point back from the atmosphere's
 * own tables on the GPU, so the vapour is in the light the sky is drawn with.
 */
export class LightProbe {
  /** Where, in the atmosphere's units: from the earth's centre. */
  readonly point = new Vector3();
  readonly towardSun = new Vector3();

  protected readonly result = instancedArray(2, "vec4");
  protected readonly kernel = Fn(() => {
    const light = splitScalarIlluminance(
      uniform(this.point),
      uniform(this.towardSun),
    ).toConst();

    this.result.element(0).assign(vec4(light.get("direct"), 0));
    this.result.element(1).assign(vec4(light.get("indirect"), 0));
  })().compute(1);

  /**
   * Runs it.
   * @returns The direct illuminance, and the indirect as takram's split
   *   illuminance gives it: the horizontal irradiance times 2π
   */
  async read(renderer: WebGPURenderer) {
    await renderer.compute(this.kernel);

    const [red, green, blue, , skyRed, skyGreen, skyBlue] = new Float32Array(
      await renderer.getArrayBufferAsync(this.result.value),
    );

    return {
      direct: [red, green, blue] as Vector3Tuple,
      indirect: [skyRed, skyGreen, skyBlue] as Vector3Tuple,
    };
  }

  dispose() {
    this.kernel.dispose();
    this.result.dispose();
  }
}

/** One channel of the light: the dome's irradiance and the ground's exitance. */
const surroundings = (sun: number, indirect: number, sinElevation: number) => {
  const dome = indirect / (2 * Math.PI);

  return {
    dome,
    ground: GROUND_ALBEDO * (sun * Math.max(sinElevation, 0) + dome),
  };
};

/**
 * Meters the light a probe read, as an incident meter with its dome up does:
 * from θ off its axis it shows (1 + cos θ) / 2 of its face.
 * @param sinElevation The sine of the sun's height above the horizon
 * @returns The sky's mean radiance, and the exposure the meter gives
 */
export const meterLight = (
  { direct, indirect }: { direct: Vector3Tuple; indirect: Vector3Tuple },
  sinElevation: number,
) => {
  const channel = (index: 0 | 1 | 2) => {
    const sun = direct[index];
    const { dome, ground } = surroundings(sun, indirect[index], sinElevation);

    return {
      // Each a Lambertian radiance, E / π, over half the sphere
      radiance: (dome + ground) / (2 * Math.PI),
      metered: (sun * (1 + sinElevation)) / 2 + 1.5 * dome + 0.5 * ground,
    };
  };
  const red = channel(0);
  const green = channel(1);
  const blue = channel(2);
  const illuminance =
    0.2126 * red.metered + 0.7152 * green.metered + 0.0722 * blue.metered;

  return {
    sky: [red.radiance, green.radiance, blue.radiance] as Vector3Tuple,
    ev100: meteredEv100(illuminance / LUMINANCE_SCALE),
  };
};
