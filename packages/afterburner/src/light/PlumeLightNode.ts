import type { FloatNode, Vector3Node } from "@aeronautic/core";
import { type Camera, Vector3 } from "three";
import {
  abs,
  cameraViewMatrix,
  clamp,
  dot,
  length,
  max,
  normalView,
  positionView,
  renderGroup,
  sign,
  sqrt,
  uniform,
  vec4,
} from "three/tsl";
import {
  type NodeBuilder,
  type NodeFrame,
  NodeUpdateType,
  PointLightNode,
} from "three/webgpu";
import type { PlumeLight } from "./PlumeLight";

/**
 * What a line of light throws on a point, exactly for a matt surface and with
 * no trigonometry. See "The light a plume throws" in docs/design/afterburner.md
 * @internal
 */
export class PlumeLightNode extends PointLightNode {
  declare light: PlumeLight;

  // Three writes it from the light's colour and intensity, and its types leave it out
  declare colorNode: Vector3Node;

  // Beside the camera, or in the world for one that is several, as a headset's
  protected readonly center = uniform(new Vector3()).setGroup(renderGroup);
  protected readonly half = uniform(new Vector3()).setGroup(renderGroup);
  protected readonly side = uniform(new Vector3()).setGroup(renderGroup);
  protected readonly radiusSquared = uniform(1).setGroup(renderGroup);

  constructor(light: PlumeLight) {
    super(light);
    this.updateType = NodeUpdateType.RENDER;
  }

  /**
   * Every matrix is final by now, so the light is where its nozzle is in this
   * very frame.
   * @hot
   */
  override update(frame: NodeFrame): undefined {
    const { light, center, half, side } = this;
    const { camera } = frame;

    light._place(frame);
    super.update(frame);

    center.value.copy(light._center);
    half.value.copy(light._half);
    side.value.copy(light._side);
    this.radiusSquared.value = light._radiusMeters * light._radiusMeters;

    if (camera && !("isArrayCamera" in camera)) {
      center.value.applyMatrix4(camera.matrixWorldInverse);
      turn(half.value, camera);
      turn(side.value, camera);
    }
  }

  override setupDirect(builder: NodeBuilder) {
    const { center, half, side } = this.inView(builder);
    const context = builder.context as { positionView?: Vector3Node };
    const middle = center.sub(context.positionView ?? positionView).toVar();

    // The mean of an engine each side of the middle, from the one light: where
    // the surface faces away from one, from the other at half the strength.
    // See "One light for both engines" in docs/design/afterburner.md
    const facing = dot(normalView, middle);
    const across = dot(normalView, side).toVar();
    const apart = clamp(
      facing.div(max(abs(across), 1e-4)).oneMinus(),
      0,
      1,
    ).toVar();

    // Nothing in a volume faces anywhere
    if (!context.positionView) {
      middle.addAssign(side.mul(sign(across)).mul(apart));
    }

    const near = middle.sub(half).toVar();
    const far = middle.add(half).toVar();

    // As thick as the flame, so what touches it is not lit without end
    const thick = this.radiusSquared as unknown as FloatNode;
    const toNear = sqrt(dot(near, near).add(thick)).toVar();
    const toFar = sqrt(dot(far, far).add(thick)).toVar();

    const towards = near.div(toNear).add(far.div(toFar)).toVar();
    const strength = max(length(towards), 1e-5).toVar();
    const spread = toNear.mul(toFar).add(dot(near, far)).add(thick);
    const color = this.colorNode.mul(strength.div(spread));

    return {
      lightDirection: towards.div(strength),
      lightColor: context.positionView
        ? color
        : color.mul(apart.mul(-0.5).add(1)),
    };
  }

  /** The line in the view space of the camera being drawn. */
  protected inView({ camera }: NodeBuilder): {
    center: Vector3Node;
    half: Vector3Node;
    side: Vector3Node;
  } {
    const center = this.center as unknown as Vector3Node;
    const half = this.half as unknown as Vector3Node;
    const side = this.side as unknown as Vector3Node;

    if (!camera || !("isArrayCamera" in camera)) return { center, half, side };

    return {
      center: cameraViewMatrix.mul(vec4(center, 1)).xyz as Vector3Node,
      half: cameraViewMatrix.mul(vec4(half, 0)).xyz as Vector3Node,
      side: cameraViewMatrix.mul(vec4(side, 0)).xyz as Vector3Node,
    };
  }
}

/** Turn a way in the world into the camera's, as long as it was. @hot */
const turn = (way: Vector3, camera: Camera) => {
  const meters = way.length();

  way.transformDirection(camera.matrixWorldInverse).multiplyScalar(meters);
};
