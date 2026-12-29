import { PointLight, Vector3 } from "three";
import type { NodeFrame } from "three/webgpu";
import { PlumeLightNode } from "./PlumeLightNode";

/**
 * Three's light for one plume, or for several side by side: a line along the
 * flame rather than a point, for what a point light costs. The batch makes them and moves them.
 * @example
 * ```tsx
 * import { AfterburnerBatch, type PlumeLight } from "@aeronautic/afterburner";
 *
 * const batch = new AfterburnerBatch({ quality: { lights: 2 } });
 *
 * batch.add();
 *
 * const [light]: readonly PlumeLight[] = batch.lights;
 *
 * console.log(light?.intensity);
 * ```
 */
export class PlumeLight extends PointLight {
  /** Where the middle of the line is, world space. @internal */
  readonly _center = new Vector3();

  /** From there to its end, world space. @internal */
  readonly _half = new Vector3();

  /** How far to each side the plumes sharing it are, world space. @internal */
  readonly _side = new Vector3();

  /** How thick the flame is, in metres. @internal */
  _radiusMeters = 1;

  /** Puts the batch's lights where its nozzles are, once a frame. @internal */
  readonly _place: (frame: NodeFrame) => void;

  constructor(place: (frame: NodeFrame) => void) {
    super(0xffffff, 0);
    this.name = "AfterburnerLight";
    this._place = place;

    // Written in the world, whatever it hangs from
    this.matrixAutoUpdate = false;
    this.matrixWorldAutoUpdate = false;
  }
}

PlumeLight.registerNode(PlumeLightNode);
