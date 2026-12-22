import {
  AtmosphereContext,
  AtmosphereLight,
  AtmosphereLightNode,
} from "@takram/three-atmosphere/webgpu";
import { Ellipsoid, Geodetic, radians } from "@takram/three-geospatial";
import { AgXToneMapping, type Camera, type Scene, Vector3 } from "three";
import { context } from "three/tsl";
import type { AnalyticLightNode, WebGPURenderer } from "three/webgpu";
import { createEnvironment } from "./atmosphere-environment";
import {
  type AtmosphereLighting,
  LightProbe,
  meterLight,
} from "./atmosphere-meter";
import { exposureAt, PARAMETERS, START_EV100 } from "./atmosphere-units";
import type { SceneAtmosphereContext } from "./takram-nodes";

/** Where the scene's origin is on the earth, and where the sun is over it. */
export type AtmospherePlace = {
  sunElevationDegrees: number;

  /** Round the horizon, from north towards east */
  sunAzimuthDegrees: number;
  latitudeDegrees: number;
  longitudeDegrees: number;
  altitudeMeters: number;
};

const position = new Vector3();
const surface = new Vector3();
const center = new Vector3();
const geodetic = new Geodetic();

const createContext = () => {
  const atmosphere = new AtmosphereContext();

  // Its noise wants temporal antialiasing to smooth it: the tables are steadier
  atmosphere.raymarchScattering = false;

  return atmosphere as unknown as SceneAtmosphereContext;
};

const createSun = () => {
  const sun = new AtmosphereLight();

  // The sky's light comes from the environment instead
  sun.indirect.value = false;

  return sun;
};

/**
 * Takram's atmosphere round a scene: the scene's frame on the earth, the sun
 * on it, what its metal reflects, and the camera's exposure from a light
 * meter at its origin. +X is north, +Y up and +Z east.
 */
export class SceneAtmosphere {
  readonly context = createContext();
  readonly sun = createSun();
  readonly place: AtmospherePlace = {
    sunElevationDegrees: 0,
    sunAzimuthDegrees: 0,
    latitudeDegrees: 0,
    longitudeDegrees: 0,
    altitudeMeters: 0,
  };

  /** Called with the light at the origin, each time it has changed. */
  onLighting?: (lighting: AtmosphereLighting) => void;

  protected readonly renderer: WebGPURenderer;
  protected readonly probe = new LightProbe();
  protected readonly towardSun = new Vector3();
  protected readonly metered = {
    sunElevationDegrees: Number.NaN,
    sunAzimuthDegrees: Number.NaN,
    altitudeMeters: Number.NaN,
  };
  protected isMetering = false;

  constructor(renderer: WebGPURenderer) {
    this.renderer = renderer;
  }

  /**
   * Puts it in the renderer's context, where its nodes look for it, and lights
   * the scene from it.
   * @returns How to take it away again
   */
  connect(scene: Scene) {
    const { renderer } = this;
    const previous = renderer.contextNode;
    const environment = createEnvironment(this.context);

    AtmosphereLight.registerNode(
      AtmosphereLightNode as unknown as new (
        light: AtmosphereLight,
      ) => AnalyticLightNode<AtmosphereLight>,
    );
    renderer.contextNode = context({
      ...(previous.value as object),
      getAtmosphere: () => this.context,
    });
    renderer.toneMapping = AgXToneMapping;
    renderer.toneMappingExposure = exposureAt(START_EV100);
    scene.environmentNode = environment.node;

    return () => {
      renderer.contextNode = previous;
      scene.environmentNode = null;
      environment.dispose();
    };
  }

  /**
   * Follows the place, and meters the light when it can have changed.
   * @hot
   */
  update(camera: Camera) {
    const { context: atmosphere, place, towardSun } = this;
    const elevation = radians(place.sunElevationDegrees);
    const azimuth = radians(place.sunAzimuthDegrees);

    atmosphere.camera = camera;
    geodetic.set(
      radians(place.longitudeDegrees),
      radians(place.latitudeDegrees),
      place.altitudeMeters,
    );
    Ellipsoid.WGS84.getNorthUpEastFrame(
      geodetic.toECEF(position),
      atmosphere.matrixWorldToECEF.value,
    );
    towardSun.set(
      Math.cos(elevation) * Math.cos(azimuth),
      Math.sin(elevation),
      Math.cos(elevation) * Math.sin(azimuth),
    );
    atmosphere.sunDirectionECEF.value
      .copy(towardSun)
      .transformDirection(atmosphere.matrixWorldToECEF.value);

    if (!this.isMetering && !this.isMetered()) void this.meter();
  }

  dispose() {
    this.probe.dispose();
    this.context.dispose();
  }

  protected isMetered() {
    const { place, metered } = this;

    return (
      metered.sunElevationDegrees === place.sunElevationDegrees &&
      metered.sunAzimuthDegrees === place.sunAzimuthDegrees &&
      metered.altitudeMeters === Math.round(place.altitudeMeters)
    );
  }

  /** Reads the light at the origin back, and exposes the frame for it. */
  protected async meter() {
    const { sunElevationDegrees, sunAzimuthDegrees, altitudeMeters } =
      this.place;

    this.isMetering = true;
    this.placeProbe();

    try {
      const light = await this.probe.read(this.renderer);

      // Before the tables are built it reads nothing: the next frame tries again
      if (!(light.indirect[1] > 0)) return;

      const { sky, ev100 } = meterLight(light, this.towardSun.y);

      Object.assign(this.metered, {
        sunElevationDegrees,
        sunAzimuthDegrees,
        altitudeMeters: Math.round(altitudeMeters),
      });
      this.renderer.toneMappingExposure = exposureAt(ev100);
      this.onLighting?.({
        sunDirection: this.towardSun.toArray(),
        sun: light.direct,
        sky,
        ev100,
      });
    } finally {
      this.isMetering = false;
    }
  }

  /**
   * Puts the probe at the scene's origin on the sphere that osculates the
   * ellipsoid there, as the atmosphere's altitude correction puts the camera.
   */
  protected placeProbe() {
    const { probe, context: atmosphere } = this;

    position.setFromMatrixPosition(atmosphere.matrixWorldToECEF.value);

    if (Ellipsoid.WGS84.projectOnSurface(position, surface)) {
      position.sub(
        Ellipsoid.WGS84.getOsculatingSphereCenter(
          surface,
          PARAMETERS.bottomRadius,
          center,
        ),
      );
    }

    probe.point.copy(position).multiplyScalar(PARAMETERS.worldToUnit);
    probe.towardSun.copy(atmosphere.sunDirectionECEF.value);
  }
}
