import type { FloatNode, Vector3Node } from "@aeronautic/core";
import type { Node } from "three/webgpu";
import type { VaporFieldNodes } from "../nodes/fieldShared";
import type { VaporBoundNodes } from "../nodes/spans";
import type { VaporUniforms } from "../vaporUniforms";

/**
 * The vapour's uniforms, as the nodes a shader reads them as.
 * @internal
 */
export type VaporMaterialNodes = {
  field: VaporFieldNodes;
  bounds: VaporBoundNodes;
  boxMin: Vector3Node;
  boxMax: Vector3Node;
  camera: Vector3Node;
  sunDirection: Vector3Node;
  sun: Vector3Node;
  sky: Vector3Node;
  exposure: FloatNode;
  extinction: FloatNode;
  anisotropy: FloatNode;
  eddyMeters: FloatNode;
  shutterSeconds: FloatNode;
  time: FloatNode;
  seed: FloatNode;
  stepScale: FloatNode;
  detail: FloatNode;
  maxSteps: Node<"int">;
  fog: VaporUniforms["fog"];
};

/**
 * Read a vapour's uniforms as nodes: three types a uniform apart from the
 * node it is.
 * @param uniforms The uniforms
 * @returns The same, as nodes
 * @internal
 */
export const materialNodes = (uniforms: VaporUniforms): VaporMaterialNodes =>
  uniforms as unknown as VaporMaterialNodes;
