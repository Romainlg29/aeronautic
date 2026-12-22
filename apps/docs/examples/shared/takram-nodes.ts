import {
  aerialPerspective as takramAerialPerspective,
  type AtmosphereContext,
  getIndirectLuminanceToPoint,
  getSplitIlluminance,
  getSplitScalarIlluminance,
} from "@takram/three-atmosphere/webgpu";
import type { Node, UniformNode } from "three/webgpu";

// Takram types its nodes against an older three, whose files three no longer
// ships: this says what they are to the one installed here

type Struct<Field extends string> = {
  get: (name: Field) => Node<"vec3">;
  toConst: () => Struct<Field>;
};

type Illuminance = Struct<"direct" | "indirect">;

/** The sun's and the sky's illuminance on a surface. */
export const splitIlluminance = getSplitIlluminance as unknown as (
  point: Node<"vec3">,
  normal: Node<"vec3">,
  towardSun: Node<"vec3">,
) => Illuminance;

/** The sun's and the sky's illuminance at a point, from every side. */
export const splitScalarIlluminance = getSplitScalarIlluminance as unknown as (
  point: Node<"vec3">,
  towardSun: Node<"vec3">,
) => Illuminance;

/** The air between two points: what it lets through and what it adds. */
export const airBetween = getIndirectLuminanceToPoint as unknown as (
  eye: Node<"vec3">,
  point: Node<"vec3">,
  shadowLength: Node<"vec2">,
  towardSun: Node<"vec3">,
) => Struct<"transmittance" | "luminance">;

/** The scene through the air in front of it, and the sky where it is empty. */
export const aerialPerspective = takramAerialPerspective as unknown as (
  color: Node,
  depth: Node,
) => Node<"vec4">;

/** The atmosphere's context, its nodes as the three installed here has them. */
export type SceneAtmosphereContext = Omit<
  AtmosphereContext,
  | "matrixWorldToECEF"
  | "sunDirectionECEF"
  | "cameraPositionUnit"
  | "altitudeCorrectionUnit"
  | "parametersNode"
> & {
  matrixWorldToECEF: UniformNode<"mat4">;
  sunDirectionECEF: UniformNode<"vec3">;
  cameraPositionUnit: Node<"vec3">;
  altitudeCorrectionUnit: Node<"vec3">;
  parametersNode: {
    bottomRadius: Node<"float">;
    groundAlbedo: Node<"vec3">;
  };
};
