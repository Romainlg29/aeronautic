import {
  Vector3,
  type Fog,
  type FogExp2,
  type Object3D,
  type PerspectiveCamera,
  type Vector2,
} from "three";
import { glarePixel } from "./glareLayout";
import { transmission, type Extinction } from "./haze";
import { fogFactor } from "./scene";

/**
 * What one camera sees of a point, through the day's haze and the scene's
 * fog. One is kept and moved from point to point, so a frame allocates none.
 * @internal
 */
export class SightLine {
  /** Where the camera is, in the world */
  readonly camera = new Vector3();

  /** The point, in the camera's view space */
  readonly view = new Vector3();

  /** What of its light the haze lets through: red, green and blue */
  readonly transmission: [number, number, number] = [1, 1, 1];

  /** What of its light the scene's fog lets through */
  kept = 1;

  /** How far it is, metres */
  distanceMeters = 1;

  /** Half a pixel's height, radians */
  pixelRadians = 0;

  protected perspective: PerspectiveCamera | null = null;
  protected fog: Fog | FogExp2 | null = null;

  /**
   * Look from a camera.
   * @param renderer What draws, for the size of a pixel
   * @param scene The scene, for its fog
   * @param camera The camera
   * @hot
   */
  from(
    renderer: { getDrawingBufferSize: (target: Vector2) => Vector2 },
    scene: Object3D,
    camera: PerspectiveCamera,
  ) {
    this.perspective = camera;
    this.fog = (scene as { fog?: Fog | FogExp2 | null }).fog ?? null;
    this.pixelRadians = glarePixel(renderer, camera);
    this.camera.setFromMatrixPosition(camera.matrixWorld);
  }

  /**
   * Look at a point.
   * @param world Where it is in the world
   * @param air The day's extinction
   * @hot
   */
  to(world: Vector3, air: Extinction) {
    this.distanceMeters = Math.max(world.distanceTo(this.camera), 1e-3);
    this.view.copy(world).applyMatrix4(this.perspective!.matrixWorldInverse);
    this.kept = 1 - fogFactor(this.fog, Math.max(-this.view.z, 0));
    transmission(air, this.distanceMeters, this.transmission);
  }

  /** The haze's and the fog's share together, over the three channels */
  get meanTransmission(): number {
    const [red, green, blue] = this.transmission;

    return (this.kept * (red + green + blue)) / 3;
  }

  /**
   * How brightly a light at the point lights the eye.
   * @param color The light's colour
   * @param intensity How much it sends this way, candela times the exposure
   * @param target Where to write it
   * @returns The brightest channel
   * @hot
   */
  illuminance(
    color: readonly [number, number, number],
    intensity: number,
    target: [number, number, number],
  ): number {
    const scale =
      (intensity * this.kept) / (this.distanceMeters * this.distanceMeters);

    target[0] = color[0] * this.transmission[0] * scale;
    target[1] = color[1] * this.transmission[1] * scale;
    target[2] = color[2] * this.transmission[2] * scale;

    return Math.max(target[0], target[1], target[2]);
  }
}
