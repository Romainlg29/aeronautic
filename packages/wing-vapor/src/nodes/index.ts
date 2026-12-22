// The vapour's TSL, for building a material of your own or changing this one

export { hashCell, valueNoise } from "@aeronautic/core";
export { patchiness } from "./noise";
export { edgeVortex } from "./edgeVortices";
export { SHAPE_ROWS, type VaporFieldNodes } from "./fieldShared";
export { tipVortex } from "./tipVortices";
export { vaporCone } from "./vaporCone";
export { vaporField, type VaporFieldSources, type VaporParts } from "./field";
export { wingSheet } from "./wingSheet";
export {
  createShapeTexture,
  createVaporTable,
  writeShapeTexture,
  writeVaporTable,
} from "../vaporTextures";
export {
  createVaporMaterial,
  type VaporMaterialOptions,
} from "../vaporMaterial";
export {
  createVaporUniforms,
  writeVaporField,
  type VaporUniforms,
} from "../vaporUniforms";
export type { VaporConstants } from "../shaderConstants";
export type { EdgePath, VaporField } from "../vaporTypes";
export type { WingShape } from "../wingShape";
