import type { FloatNode, Vector2Node, Vector3Node } from "../nodeTypes";
import type { DataArrayTexture } from "three";
import {
  abs,
  attribute,
  clamp,
  cos,
  exp,
  float,
  floor,
  hash,
  int,
  ivec2,
  log,
  max,
  normalize,
  positionGeometry,
  select,
  sign,
  sin,
  sqrt,
  textureLoad,
  vec2,
  vec3,
} from "three/tsl";
import type { Node } from "three/webgpu";
import type { PuffUniforms } from "./puffUniforms";
import { GLOW_BLOCK, PUFF_BLOCKS, PUFF_ROW } from "./puffGeometry";
import {
  PUFF_SIZE_MAX,
  PUFF_SIZE_MIN,
  PUFF_SIZE_STEPS,
  PUFF_UNMIXEDNESS,
} from "./puffGrids";

/**
 * (4π)^3/2 I² / 2π, which turns λ σ into the (1 - u²) / u³ a puff's size u
 * solves
 */
const SIZE_CONSTANT =
  (PUFF_UNMIXEDNESS ** 2 * (4 * Math.PI) ** 1.5) / (2 * Math.PI);

/**
 * One puff, as the CPU laid it
 * @internal
 */
export type PuffNodes = {
  /** Its engine's trail */
  owner: FloatNode;

  /** Where on the grid it is: what its place in the plume is drawn from */
  name: FloatNode;

  /** The seconds of trail its ice and its size stand for */
  massSeconds: FloatNode;
  sizeSeconds: FloatNode;

  /** The plume there: its extinction and its width */
  extinction: FloatNode;
  sigma: FloatNode;

  /** How fast the trail runs back through the air, and which way */
  flown: FloatNode;
  axis: Vector3Node;

  /** Where the trail's axis is */
  axisPoint: Vector3Node;

  /** The share of the light it stops that it takes: soot's, none for ice */
  absorbed: FloatNode;
};

/**
 * A texel's place, from whole floats: turned to integers as one vector,
 * which TSL keeps, where it drops a lone float's turn to an int.
 * @param x Its column
 * @param y Its row
 * @returns The place
 */
const texel = (x: FloatNode, y: FloatNode) =>
  ivec2(vec2(x, y) as unknown as Node<"int">);

/**
 * The direction `foldDirection` folded.
 * @param folded The two numbers
 * @returns The direction, unit length
 */
const unfoldDirection = (folded: Vector2Node): Vector3Node => {
  const z = float(1).sub(abs(folded.x)).sub(abs(folded.y));
  const under = max(z.negate(), 0);
  const back = (component: FloatNode) =>
    component.sub(select(component.lessThan(0), under.negate(), under));

  return normalize(
    vec3(back(folded.x), back(folded.y), z),
  ) as unknown as Vector3Node;
};

/**
 * The error function, to 1.5e-7: Abramowitz and Stegun's 7.1.26.
 * @param x Its argument
 * @returns erf(x)
 * @internal
 */
export const erf = (x: FloatNode): FloatNode => {
  const magnitude = abs(x);
  const inverse = float(1).div(magnitude.mul(0.3275911).add(1));
  const poly = inverse
    .mul(1.061405429)
    .sub(1.453152027)
    .mul(inverse)
    .add(1.421413741)
    .mul(inverse)
    .sub(0.284496736)
    .mul(inverse)
    .add(0.254829592)
    .mul(inverse);

  return sign(x).mul(
    float(1).sub(poly.mul(exp(magnitude.mul(magnitude).negate()))),
  );
};

/**
 * Read the puff a corner belongs to.
 * @param puffs The puffs, from `createPuffTexture`
 * @returns The puff
 * @internal
 */
export const readPuff = (puffs: DataArrayTexture): PuffNodes => {
  const puff = positionGeometry.z;
  const owner = attribute("puffEngine", "float") as unknown as FloatNode;

  // Its texel of each block, and its layer, as whole floats
  const column = puff.mod(PUFF_ROW) as unknown as FloatNode;
  const layer = int(floor(puff.div(PUFF_ROW)));
  const block = (index: FloatNode) =>
    textureLoad(puffs, texel(column, index)).depth(layer);
  const written = block(float(0) as unknown as FloatNode);
  const optics = block(float(1) as unknown as FloatNode);
  const place = block(owner.add(PUFF_BLOCKS) as unknown as FloatNode);

  return {
    owner,
    name: written.x as unknown as FloatNode,
    massSeconds: written.y as unknown as FloatNode,
    sizeSeconds: written.z as unknown as FloatNode,
    extinction: written.w as unknown as FloatNode,
    sigma: max(optics.x, 1e-4) as unknown as FloatNode,
    flown: max(optics.y, 1e-3) as unknown as FloatNode,
    axis: unfoldDirection(optics.zw as unknown as Vector2Node),
    axisPoint: place.xyz as unknown as Vector3Node,
    absorbed: place.w as unknown as FloatNode,
  };
};

/**
 * The light that lights near it leave a puff scattering to the camera.
 * @param puffs The puffs, with a `GLOW_BLOCK`
 * @returns The radiance
 * @internal
 */
export const readGlow = (puffs: DataArrayTexture): Vector3Node => {
  const puff = positionGeometry.z;

  return textureLoad(
    puffs,
    texel(
      puff.mod(PUFF_ROW) as unknown as FloatNode,
      float(GLOW_BLOCK) as unknown as FloatNode,
    ),
  ).depth(int(floor(puff.div(PUFF_ROW)))).rgb as unknown as Vector3Node;
};

/**
 * How big a puff is, against the plume: what makes the plume wander by a
 * quarter for how far apart the puffs are, by Newton's steps from one as
 * puffGrids.ts does.
 * @param puff The puff
 * @returns Its σ over the plume's
 * @internal
 */
export const sizePuff = ({
  sigma,
  flown,
  sizeSeconds,
}: PuffNodes): FloatNode => {
  const perWidth = sigma.div(flown.mul(max(sizeSeconds, 1e-9)));
  const scale = perWidth.mul(SIZE_CONSTANT);
  let size = float(1) as unknown as FloatNode;

  for (let step = 0; step < PUFF_SIZE_STEPS; step++) {
    const square = size.mul(size);
    const value = scale.mul(square.mul(size)).add(square).sub(1);
    const slope = scale.mul(square).mul(3).add(size.mul(2));

    size = size.sub(value.div(slope)) as unknown as FloatNode;
  }

  return clamp(size, PUFF_SIZE_MIN, PUFF_SIZE_MAX) as unknown as FloatNode;
};

/**
 * Where in the plume a puff is: three normal draws from its name and engine,
 * by Box and Muller, in the air's axes.
 * @param puff The puff
 * @param size Its σ over the plume's
 * @param air The air's axes now
 * @returns Its centre
 * @internal
 */
export const scatterPuff = (
  { name, owner, sigma, axisPoint }: PuffNodes,
  size: FloatNode,
  air: PuffUniforms["air"],
): Vector3Node => {
  // Each draw hashes the last, scaled to the 2^24 integers a float holds
  // exactly
  const draw = (seed: FloatNode, salt: FloatNode | number) =>
    hash(seed.mul(16777216).add(salt)) as unknown as FloatNode;
  const first = draw(hash(name) as unknown as FloatNode, owner.mul(4).add(1));
  const second = draw(first, 2);
  const third = draw(second, 3);
  const fourth = draw(third, 4);
  const radius = (uniform: FloatNode) => sqrt(log(max(uniform, 1e-7)).mul(-2));
  const scatter = vec3(
    radius(first).mul(cos(second.mul(2 * Math.PI))),
    radius(first).mul(sin(second.mul(2 * Math.PI))),
    radius(third).mul(cos(fourth.mul(2 * Math.PI))),
  );
  const spread = sigma.mul(sqrt(float(1).sub(size.mul(size))));

  return axisPoint.add(
    (air as unknown as Node<"mat3">).mul(scatter).mul(spread),
  ) as unknown as Vector3Node;
};
