import type { FloatNode, Vector3Node } from "@aeronautic/core";
import { type Camera, Vector3 } from "three";
import {
  If,
  abs,
  cameraViewMatrix,
  clamp,
  dot,
  length,
  max,
  normalView,
  positionView,
  renderGroup,
  select,
  sqrt,
  uniform,
  vec3,
  vec4,
} from "three/tsl";
import {
  type NodeBuilder,
  type NodeFrame,
  NodeUpdateType,
  PhysicalLightingModel,
  PointLightNode,
} from "three/webgpu";
import { flameGlint } from "./flameGlint";
import type { PlumeLight } from "./PlumeLight";

type DirectLight = { lightDirection: Vector3Node; lightColor: Vector3Node };

type LitContext = {
  lightingModel: PhysicalLightingModel;
  reflectedLight: Parameters<
    PhysicalLightingModel["direct"]
  >[0]["reflectedLight"];
};

/** Whether the highlight is the one `flameGlint` is worked out for. */
const hasPlainHighlight = (builder: NodeBuilder) => {
  const { lightingModel } = builder.context as Partial<LitContext>;

  return (
    lightingModel instanceof PhysicalLightingModel &&
    !lightingModel.anisotropy &&
    !lightingModel.retroreflection
  );
};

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

  /** A burner that is out costs one comparison. */
  override setup(builder: NodeBuilder): undefined {
    If(max(this.colorNode.x, this.colorNode.z).greaterThan(0), () => {
      super.setup(builder);
    });
  }

  override setupDirect(builder: NodeBuilder): DirectLight | undefined {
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
    // Never no side, as `sign` would have it: a sea faces both alike
    const facingSide = side.mul(select(across.lessThan(0), -1, 1)).toVar();

    if (!context.positionView) middle.addAssign(facingSide.mul(apart));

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

    const lightDirection = towards.div(strength);

    if (context.positionView) return { lightDirection, lightColor: color };

    const farShare = apart.oneMinus().toVar();
    const matt = {
      lightDirection,
      lightColor: color.mul(farShare.add(1).mul(0.5)),
    };

    if (!hasPlainHighlight(builder)) return matt;

    const glint = flameGlint({
      middle,
      half,
      side: facingSide,
      farShare,
      radiusSquared: thick,
    });

    this.addBoth(builder, matt, {
      lightDirection: glint.direction,
      lightColor: this.colorNode.mul(glint.strength),
    });

    // Both are added already
    return undefined;
  }

  /** The matt part of the surface lit from one way, its highlight from another. */
  protected addBoth(
    builder: NodeBuilder,
    matt: DirectLight,
    glint: DirectLight,
  ) {
    const { lightingModel, reflectedLight } = builder.context as LitContext;
    const unused = vec3(0).toVar();

    lightingModel.direct(
      {
        ...matt,
        lightNode: this,
        reflectedLight: { ...reflectedLight, directSpecular: unused },
      },
      builder,
    );

    // A coat and a sheen are lit once, with the matt part
    const { clearcoatSpecularDirect, sheenSpecularDirect } = lightingModel;

    lightingModel.clearcoatSpecularDirect = unused;
    lightingModel.sheenSpecularDirect = unused;
    lightingModel.direct(
      {
        ...glint,
        lightNode: this,
        reflectedLight: { ...reflectedLight, directDiffuse: unused },
      },
      builder,
    );
    lightingModel.clearcoatSpecularDirect = clearcoatSpecularDirect;
    lightingModel.sheenSpecularDirect = sheenSpecularDirect;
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
