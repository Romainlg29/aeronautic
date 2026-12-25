import { StatefulEffect, type SceneBackdrop } from "@aeronautic/core";
import { Group, Matrix4, type Camera, type Object3D } from "three";
import { FireLights } from "./FireLights";
import type { PuffLook } from "./look";
import { PuffLayer } from "./puffs/PuffLayer";

/** What it reads of three's `WebGPURenderer`. */
type Renderer = { info: { frame: number } };

/** How a `PuffEffect` is made. */
type PuffEffectOptions = {
  name: string;
  puffs: number;
  lights: number;
  backdrop?: SceneBackdrop;
};

/**
 * What the explosions and the damage share: a clock that turns once a frame,
 * however many cameras draw, then the puffs laid for each camera.
 * @internal
 */
export abstract class PuffEffect<
  State extends object,
> extends StatefulEffect<State> {
  /** Goes in the scene, or in the aircraft */
  readonly group = new Group();

  /** How fast its clock runs, one being real time */
  timeScale = 1;

  protected readonly layer: PuffLayer;
  protected readonly lights: FireLights;

  /** The world's axes to the group's */
  protected readonly toGroup = new Matrix4();
  protected timeSeconds = 0;

  protected frameNumber = -1;
  protected lastMilliseconds = -1;

  constructor({ name, puffs, lights, backdrop }: PuffEffectOptions) {
    super();
    this.group.name = name;
    this.layer = new PuffLayer(puffs, backdrop);
    this.lights = new FireLights(this.group);
    this.lights.resize(lights);

    const { mesh } = this.layer;

    mesh.name = `${name}Puffs`;
    mesh.onBeforeRender = (renderer, scene, camera) =>
      this.draw((renderer as unknown as Renderer).info.frame, scene, camera);
    this.group.add(mesh);
  }

  /** What is drawn: put it in a volume pass's scene to draw it there */
  get mesh(): Object3D {
    return this.layer.mesh;
  }

  /** Free the GPU resources and three's lights. It cannot be used afterwards */
  dispose() {
    this.group.removeFromParent();
    this.layer.dispose();
    this.lights.dispose();
  }

  /** Move everything on by a while. */
  protected abstract step(deltaSeconds: number): void;

  /** Lay every puff there is now, into `layer`. */
  protected abstract lay(): void;

  /** Light the scene, into `lights`. */
  protected abstract shine(): void;

  protected setLook(look: PuffLook) {
    this.layer.setLook(look);
    this.lights.setLook(look);
  }

  /** @hot */
  protected draw(frame: number, scene: Object3D, camera: Camera) {
    const { group, layer, lights } = this;

    if (frame !== this.frameNumber) {
      this.frameNumber = frame;
      this.step(this.elapse());
      this.toGroup.copy(group.matrixWorld).invert();
      lights.begin();
      this.shine();
      lights.end();
    }

    layer.begin(group.matrixWorld, camera, scene);
    this.lay();
    layer.end();
  }

  /** The clock moved on to now, and by how much. @hot */
  protected elapse(): number {
    const now = performance.now();
    const seconds =
      this.lastMilliseconds < 0
        ? 0
        : ((now - this.lastMilliseconds) / 1000) * this.timeScale;

    this.lastMilliseconds = now;
    this.timeSeconds += seconds;

    return seconds;
  }
}
