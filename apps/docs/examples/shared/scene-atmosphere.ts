import { bakedAtmosphereTexturesUrl } from "@earthkit/baked-atmosphere";
import { Atmosphere } from "@earthkit/globe";
import type { SunAndSkyIlluminance } from "@earthkit/globe/atmosphere";
import {
  AgXToneMapping,
  DirectionalLight,
  Matrix4,
  type PerspectiveCamera,
  type Scene,
  Vector3,
} from "three";
import type { WebGPURenderer } from "three/webgpu";
import { SkyEnvironment } from "./atmosphere-environment";
import { type AtmosphereLighting, meterLight } from "./atmosphere-meter";
import { createBackdrop } from "./atmosphere-output";
import { exposureAt, PARAMETERS, START_EV100 } from "./atmosphere-units";
import {
  type AtmospherePlace,
  DATE,
  EarthCamera,
  placeUnderSun,
} from "./earth-frame";

const origin = new Vector3();
const earthToWorld = new Matrix4();

/**
 * Earthkit's atmosphere round a scene that stays at its own origin: where the
 * scene is on the earth, the sun on it, what its metal reflects, and the
 * camera's exposure from a light meter at its origin.
 */
export class SceneAtmosphere {
  /** Its tables baked: 3 MB to download, in place of seconds to work out. */
  readonly atmosphere = new Atmosphere({
    parameters: PARAMETERS,
    precomputedTextures: bakedAtmosphereTexturesUrl,
  });
  readonly sun = new DirectionalLight();
  readonly place: AtmospherePlace = {
    sunElevationDegrees: 0,
    sunAzimuthDegrees: 0,
    altitudeMeters: 0,
  };

  /** What the volume pass draws under the effects. */
  readonly backdrop: ReturnType<typeof createBackdrop>;

  /** Called with the light at the origin, each time it has changed. */
  onLighting?: (lighting: AtmosphereLighting) => void;

  protected readonly renderer: WebGPURenderer;
  protected readonly camera = new EarthCamera();
  protected readonly worldToEarth = new Matrix4();
  protected readonly environment: SkyEnvironment;
  protected readonly light: SunAndSkyIlluminance = {
    sun: new Vector3(),
    sky: new Vector3(),
    skyAvailable: false,
  };
  protected readonly metered = {
    sunElevationDegrees: Number.NaN,
    sunAzimuthDegrees: Number.NaN,
    altitudeMeters: Number.NaN,
  };
  protected scene: Scene | null = null;

  constructor(renderer: WebGPURenderer) {
    this.renderer = renderer;

    // Drawn as an eye used to the dark sees them, and this camera is metered
    this.atmosphere.starIntensity = 0;
    this.atmosphere.airglowIntensity = 0;
    this.atmosphere.moonlightIntensity = 0;
    this.backdrop = createBackdrop(this.atmosphere, this.camera);
    this.environment = new SkyEnvironment(renderer, this.atmosphere, {
      camera: this.camera,
      worldToEarth: this.worldToEarth,
    });
  }

  /**
   * Loads its tables, and lights the scene once they are there.
   * @returns How to take it away again
   */
  connect(scene: Scene) {
    const { renderer } = this;

    this.scene = scene;
    renderer.toneMapping = AgXToneMapping;
    renderer.toneMappingExposure = exposureAt(START_EV100);
    this.atmosphere.install(renderer);

    return () => {
      this.scene = null;
      scene.environment = null;
    };
  }

  /**
   * Follows the place, and meters the light when it has changed.
   * @hot
   */
  update(camera: PerspectiveCamera) {
    placeUnderSun(this.place, this.worldToEarth);
    this.camera.follow(camera, this.worldToEarth);
    this.atmosphere.update(this.camera, DATE);

    if (!this.isMetered()) this.meter();
  }

  dispose() {
    this.environment.dispose();
    this.atmosphere.dispose();
    this.sun.dispose();
  }

  protected isMetered() {
    const { place, metered } = this;

    return (
      metered.sunElevationDegrees === place.sunElevationDegrees &&
      metered.sunAzimuthDegrees === place.sunAzimuthDegrees &&
      metered.altitudeMeters === Math.round(place.altitudeMeters)
    );
  }

  /** Reads the light at the origin, and exposes the frame for it. */
  protected meter() {
    const { atmosphere, place, light, sun, worldToEarth } = this;

    atmosphere.getSunAndSkyIlluminance(
      origin.setFromMatrixPosition(worldToEarth),
      light,
    );

    // Until the tables are read back there is no skylight: the next frame tries
    if (!light.skyAvailable || !this.scene) return;

    Object.assign(this.metered, place, {
      altitudeMeters: Math.round(place.altitudeMeters),
    });

    // The sun back in the scene's own frame, whose axes are the matrix's columns
    sun.position
      .copy(atmosphere.sunDirectionECEF)
      .transformDirection(earthToWorld.copy(worldToEarth).transpose());
    sun.color.setRGB(light.sun.x, light.sun.y, light.sun.z);
    this.scene.environment = this.environment.update();

    const { sky, ev100 } = meterLight(light, sun.position.y);

    this.renderer.toneMappingExposure = exposureAt(ev100);
    this.onLighting?.({
      sunDirection: sun.position.toArray(),
      sun: light.sun.toArray(),
      sky,
      ev100,
    });
  }
}
