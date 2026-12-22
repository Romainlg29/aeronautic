import { BufferGeometry, Float32BufferAttribute } from "three";
import {
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three/webgpu";
import type {
  Vector4Node,
  Vector3Node,
  Vector2Node,
  SceneBackdrop,
} from "@aeronautic/core";
import { attribute, exp, float, vec4 } from "three/tsl";
import { unlessHidden } from "./hidden";

// The flare's smoke
// See docs/design/countermeasures.md

/**
 * Points a smoke trail keeps, its flare's head among them while it burns
 * @internal
 */
export const SMOKE_POINTS = 32;

/**
 * Vertices a trail: two triangles between each two points
 * @internal
 */
export const SMOKE_VERTICES = (SMOKE_POINTS - 1) * 6;

/**
 * The ribbon's half width, in σ: all but 5 % of the smoke across it
 * @internal
 */
export const SMOKE_SIGMAS = 2;

/**
 * The thinnest smoke kept, as its optical depth through its middle
 * @internal
 */
export const SMOKE_FAINTEST = 0.02;

/**
 * The smoke's ribbons, rewritten each frame.
 * @param count How many trails
 * @returns The geometry: positions in the group's frame, the light each
 * point scatters, and where across the ribbon it is with the depth there
 * @internal
 */
export const createSmokeGeometry = (count: number): BufferGeometry => {
  const geometry = new BufferGeometry();
  const vertices = Math.max(count, 1) * SMOKE_VERTICES;

  for (const [name, size] of [
    ["position", 3],
    ["color", 3],
    ["smoke", 2],
  ] as const) {
    geometry.setAttribute(
      name,
      new Float32BufferAttribute(new Float32Array(vertices * size), size),
    );
  }

  geometry.setDrawRange(0, 0);

  return geometry;
};

/**
 * The smoke's material: its depth across the ribbon a Gaussian's, the
 * light it scatters shown as much as it hides what is behind.
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createSmokeMaterial = (
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });

  const smoke = attribute("smoke", "vec2") as unknown as Vector2Node;
  const across = smoke.x.mul(SMOKE_SIGMAS);
  const tau = smoke.y.mul(exp(across.mul(across).mul(-0.5)));
  const alpha = float(1).sub(exp(tau.negate()));

  material.fragmentNode = unlessHidden(
    vec4(
      (attribute("color", "vec3") as unknown as Vector3Node).mul(alpha),
      alpha,
    ) as unknown as Vector4Node,
    backdrop,
  );
  material.blending = CustomBlending;
  material.blendSrc = OneFactor;
  material.blendDst = OneMinusSrcAlphaFactor;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneMinusSrcAlphaFactor;

  return material;
};

/**
 * Henyey and Greenstein's phase function.
 * @param cosine The cosine of the angle the light is turned through
 * @param asymmetry The asymmetry
 * @returns Per steradian
 * @example
 * ```tsx
 * import { henyeyGreenstein } from "@aeronautic/countermeasures/physics";
 *
 * const result = henyeyGreenstein(0.5, 0.7);
 *
 * console.log(result);
 * ```
 */
export const henyeyGreenstein = (cosine: number, asymmetry: number): number => {
  const g2 = asymmetry * asymmetry;
  const turned = Math.max(1 + g2 - 2 * asymmetry * cosine, 1e-6);

  // To the 3/2, by the root: thousands a frame, and a power is far slower
  return (1 - g2) / (4 * Math.PI * turned * Math.sqrt(turned));
};

/**
 * How wide the smoke has spread.
 * @param sigma0Meters Its σ when laid
 * @param turbulenceSquareMetersPerCubicSecond The air's turbulence, its dissipation rate ε
 * @param ageSeconds How long since
 * @returns σ, metres
 * @example
 * ```tsx
 * import { smokeSigma } from "@aeronautic/countermeasures/physics";
 *
 * const result = smokeSigma(0.3, 1e-3, 5);
 *
 * console.log(result);
 * ```
 */
export const smokeSigma = (
  sigma0Meters: number,
  turbulenceSquareMetersPerCubicSecond: number,
  ageSeconds: number,
): number => {
  const age = Math.max(ageSeconds, 0);

  return Math.sqrt(
    sigma0Meters * sigma0Meters +
      0.5 * Math.max(turbulenceSquareMetersPerCubicSecond, 0) * age * age * age,
  );
};
