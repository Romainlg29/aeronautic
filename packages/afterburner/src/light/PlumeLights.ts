import { type Camera, Color, type Object3D, Vector3 } from "three";
import type { NodeFrame } from "three/webgpu";
import type { AfterburnerBatch } from "../AfterburnerBatch";
import type { AfterburnerNozzle } from "../AfterburnerNozzle";
import { worldElements } from "../batchLayout";
import { PlumeLight } from "./PlumeLight";
import { refreshGlow } from "./refreshGlow";

// Plumes whose light is added up in one frame, at most: a formation lighting
// its burners at once takes a few frames over it
const REFRESHES_PER_FRAME = 2;

// How far apart two plumes may be and share a light, in their half-lengths
const SHARED_HALF_LENGTHS = 2;

const cameraPosition = new Vector3();
const axis = new Vector3();
const offset = new Vector3();
const scratchColor = new Color();

/** The top of the tree an object is in. @hot */
const rootOf = (object: Object3D): Object3D => {
  let root = object;

  while (root.parent) root = root.parent;

  return root;
};

/**
 * A batch's lights: a fixed pool, always there, for three compiles every lit
 * material again when a light comes or goes; one at no intensity stays.
 * @internal
 */
export class PlumeLights {
  lights: PlumeLight[] = [];

  protected readonly batch: AfterburnerBatch;
  protected frame = -1;
  protected next = 0;

  constructor(batch: AfterburnerBatch) {
    this.batch = batch;
  }

  /** Have as many lights as the quality says, once there is a nozzle. */
  resize() {
    const { batch } = this;
    const count = batch.nozzles.length > 0 ? batch.quality.lights : 0;

    // Kept once there: the last nozzle leaving would recompile the scene
    if (count !== this.lights.length && batch.nozzles.length > 0) {
      this.dispose();

      for (let index = 0; index < count; index++) {
        this.lights.push(new PlumeLight((frame) => this.place(frame)));
      }
    }

    this.hang();
  }

  /**
   * Hang the lights in the scene the nozzles are in: under the batch's mesh,
   * or beside them when the mesh is in a volume pass's scene of its own.
   * @hot
   */
  hang() {
    const { mesh, nozzles } = this.batch;

    if (nozzles.length === 0 || this.lights.length === 0) return;

    const { object } = nozzles[0];
    const root = object ? rootOf(object) : mesh;
    const isApart = "isScene" in root && root !== rootOf(mesh);
    const parent = isApart ? root : mesh;

    for (const light of this.lights) {
      if (light.parent !== parent) parent.add(light);
    }
  }

  /**
   * Put the lights on the plumes, the first time a frame asks.
   * @hot
   */
  place({ frameId, camera }: NodeFrame) {
    if (frameId === this.frame || !camera) return;

    this.frame = frameId;
    this.follow();
    this.look(camera);

    for (const light of this.lights) {
      const first = this.brightest();

      if (first) this.gather(light, first);
      else light.intensity = 0;
    }
  }

  dispose() {
    for (const light of this.lights) {
      light.removeFromParent();
      light.dispose();
    }

    this.lights = [];
  }

  /** Where each plume's light is now, and how bright, a few at a time. @hot */
  protected follow() {
    const { _nozzles: nozzles, _profile: profile } = this.batch;
    const count = nozzles.length;
    let left = REFRESHES_PER_FRAME;

    // From where the last frame stopped, so each has its turn
    for (let step = 0; step < count && left > 0; step++) {
      this.next = (this.next + 1) % count;
      if (refreshGlow(nozzles[this.next], profile)) left--;
    }

    for (const nozzle of nozzles) {
      const { _light: light } = nozzle;
      const elements = worldElements(nozzle);

      light.holder = null;
      axis.set(elements[8], elements[9], elements[10]).normalize();
      light.center
        .set(elements[12], elements[13], elements[14])
        .addScaledVector(axis, light.glow.centerMeters);
    }
  }

  /** @hot */
  protected look(camera: Camera) {
    cameraPosition.setFromMatrixPosition(camera.matrixWorld);
  }

  /** The brightest plume from the camera that no light has yet. @hot */
  protected brightest(): AfterburnerNozzle | null {
    let found: AfterburnerNozzle | null = null;
    let most = 0;

    if (!this.batch.mesh.visible) return found;

    for (const nozzle of this.batch._nozzles) {
      const { luminance, center, holder } = nozzle._light;
      const seen =
        luminance / Math.max(center.distanceToSquared(cameraPosition), 1);

      if (!holder && seen > most) {
        most = seen;
        found = nozzle;
      }
    }

    return found;
  }

  /**
   * Light the scene from a plume and those beside it, as one line as bright as
   * all of them, in the middle of their light.
   * @hot
   */
  protected gather(light: PlumeLight, first: AfterburnerNozzle) {
    const { center: middle, glow: widest } = first._light;
    const reach =
      SHARED_HALF_LENGTHS * widest.halfLengthMeters + widest.radiusMeters;
    let total = 0;

    light._center.set(0, 0, 0);
    light._half.set(0, 0, 0);
    light.color.setRGB(0, 0, 0);

    for (const nozzle of this.batch._nozzles) {
      const { _light: other } = nozzle;
      const { glow, luminance, center, holder } = other;

      if (holder || luminance <= 0 || center.distanceTo(middle) > reach) {
        continue;
      }

      const elements = worldElements(nozzle);

      other.holder = light;
      total += luminance;
      light.color.add(scratchColor.setRGB(glow.red, glow.green, glow.blue));

      // Measured from the first: the world's own numbers may be a planet's
      offset.subVectors(center, middle);
      light._center.addScaledVector(offset, luminance);
      axis.set(elements[8], elements[9], elements[10]).normalize();
      light._half.addScaledVector(axis, glow.halfLengthMeters * luminance);
    }

    light._center.divideScalar(total).add(middle);
    light._half.divideScalar(total);
    this.spread(light, total);

    // A colour of its own at a luminance of one, as three's lights are
    light.color.multiplyScalar(1 / total);
    light.intensity = total * this.batch._profile.exposure;
    light.matrixWorld.setPosition(light._center);
  }

  /** How far to each side a light's plumes are, and how thick. @hot */
  protected spread(light: PlumeLight, total: number) {
    const { _side: side } = light;
    let square = 0;

    side.set(0, 0, 0);
    axis.copy(light._half).normalize();

    for (const { _light: other } of this.batch._nozzles) {
      if (other.holder !== light) continue;

      const { radiusMeters } = other.glow;
      const share = other.luminance / total;

      offset.subVectors(other.center, light._center);
      offset.addScaledVector(axis, -offset.dot(axis));
      square += (radiusMeters * radiusMeters + offset.lengthSq()) * share;
      // Both ways alike: an engine on the left counts as one on the right
      side.addScaledVector(offset, offset.dot(side) < 0 ? -share : share);
    }

    light._radiusMeters = Math.sqrt(Math.max(square - side.lengthSq(), 1e-4));
  }
}
