import { type SceneFogUniforms, createSceneFog } from "@aeronautic/core";
import { Vector3, Vector4 } from "three";
import { uniform, uniformArray } from "three/tsl";
import type { UniformNode } from "three/webgpu";
import { MAX_TUBES, TUBE_VECTORS, type VaporTubes, writeTube } from "./tubes";
import type { VaporConstants } from "./shaderConstants";
import type { VaporField } from "./vaporTypes";

/**
 * The names of every uniform the field reads, from the CPU's field and its
 * constants.
 */
const FIELD_KEYS: (keyof (VaporField & VaporConstants))[] = [
  "mach",
  "speedMetersPerSecond",
  "cosAlpha",
  "sinAlpha",
  "flowZ",
  "rollBias",
  "slipBias",
  "vortexKelvin",
  "saturationDeficit",
  "semispanMeters",
  "rootSpanMeters",
  "tipLeadingMeters",
  "tipChordMeters",
  "tipHeightMeters",
  "sectionLiftMeters",
  "reachChordMeters",
  "separation",
  "cos2Sweep",
  "edgeCos",
  "normalMach",
  "tipCirculation",
  "tipCore2SquareMeters",
  "tipStart2SquareMeters",
  "tipRollupMeters",
  "tipGrowthMeters",
  "tipDescent",
  "tipReachMeters",
  "tipBoundMeters",
  "trailSpacingMeters",
  "secondSemispanMeters",
  "secondTipLeadingMeters",
  "secondTipChordMeters",
  "secondTipHeightMeters",
  "secondCirculation",
  "secondCore2SquareMeters",
  "secondStart2SquareMeters",
  "secondRollupMeters",
  "secondGrowthMeters",
  "secondDescent",
  "secondReachMeters",
  "secondBoundMeters",
  "secondSpacingMeters",
  "edgeApexMeters",
  "edgeGradient",
  "edgeLengthMeters",
  "edgeCore",
  "edgeHeight",
  "edgeBurstMeters",
  "edgeBoundMeters",
  "wingBoundMeters",
  "evaporationMeters",
  "noseMeters",
  "bodyLengthMeters",
  "bodyRadiusMeters",
  "bodyHeightMeters",
  "coneStrength",
  "coneShock",
  "coneShockWidth",
  "coneFade",
  "coneBoundMeters",
  "wingScale",
  "wingSonic",
  "wingBeta",
  "wingKt",
  "wingCap",
  "wingReach",
  "wingTravel",
  "wingSupersonic",
  "coneScale",
  "coneBeta",
  "coneKt",
  "coneCap",
  "coneReachMeters",
];

type FloatUniform = UniformNode<"float", number>;

type Vec3Uniform = UniformNode<"vec3", Vector3>;

/**
 * The uniforms one vapour material is driven by.
 */
export type VaporUniforms = {
  field: { [Key in keyof (VaporField & VaporConstants)]: FloatUniform };

  /** The box, in the canonical frame */
  boxMin: Vec3Uniform;
  boxMax: Vec3Uniform;

  /** Inside it: what each ray is tested against, by `writeVaporBounds` */
  bounds: {
    tubes: { array: unknown[] };
    positiveEnd: UniformNode<"int", number>;
    negativeEnd: UniformNode<"int", number>;
    end: UniformNode<"int", number>;
    wingMin: Vec3Uniform;
    wingMax: Vec3Uniform;
  };

  /** The camera, in the canonical frame */
  camera: Vec3Uniform;

  /**
   * Which way the sunlight comes from, in the canonical frame, and the
   * light's colour times its brightness
   */
  sunDirection: Vec3Uniform;
  sun: Vec3Uniform;
  sky: Vec3Uniform;

  exposure: FloatUniform;

  /** Extinction per metre per gram of water per cubic metre */
  extinction: FloatUniform;

  anisotropy: FloatUniform;
  eddyMeters: FloatUniform;
  shutterSeconds: FloatUniform;

  /** Seconds */
  time: FloatUniform;

  /**
   * Where in the moisture's noise this aircraft flies, so two do not fog in
   * lockstep
   */
  seed: FloatUniform;

  /**
   * How much coarser than its parts ask the march may step, one or more: the
   * more of the screen the vapour covers, the more
   */
  stepScale: FloatUniform;

  /** Whether the moisture's patches are drawn: 1 near, 0 far */
  detail: FloatUniform;

  /** The most iterations the march may take */
  maxSteps: UniformNode<"int", number>;

  /** The fog of the scene it is drawn in, written every render */
  fog: SceneFogUniforms;
};

/**
 * Make the uniforms a vapour material is driven by.
 * @returns Fresh uniforms, zeroed
 * @example
 * ```tsx
 * import { createVaporUniforms } from "@aeronautic/wing-vapor/nodes";
 *
 * const uniforms = createVaporUniforms();
 *
 * console.log(uniforms);
 * ```
 */
export const createVaporUniforms = (): VaporUniforms => {
  const field = {} as VaporUniforms["field"];

  for (const key of FIELD_KEYS) {
    field[key] = uniform(0).setName(`wing_vapor_${key}`) as FloatUniform;
  }

  const count = (value: number) =>
    uniform(value, "int") as UniformNode<"int", number>;

  const vector = (name: string) =>
    uniform(new Vector3()).setName(
      `wing_vapor_${name}`,
    ) as unknown as Vec3Uniform;

  return {
    field,
    boxMin: vector("boxMin"),
    boxMax: vector("boxMax"),
    // Not written yet, so no ray is dropped
    bounds: {
      tubes: uniformArray(
        Array.from({ length: MAX_TUBES * TUBE_VECTORS }, () => new Vector4()),
        "vec4",
      ).setName("wing_vapor_tubes") as unknown as { array: unknown[] },
      positiveEnd: count(0),
      negativeEnd: count(0),
      end: count(-1),
      wingMin: vector("wingMin"),
      wingMax: vector("wingMax"),
    },
    camera: vector("camera"),
    sunDirection: vector("sunDirection"),
    sun: vector("sun"),
    sky: vector("sky"),
    exposure: uniform(1) as FloatUniform,
    extinction: uniform(1.5) as FloatUniform,
    anisotropy: uniform(0.75) as FloatUniform,
    eddyMeters: uniform(0.6) as FloatUniform,
    shutterSeconds: uniform(1 / 60) as FloatUniform,
    time: uniform(0) as FloatUniform,
    seed: uniform(0) as FloatUniform,
    stepScale: uniform(1) as FloatUniform,
    detail: uniform(1) as FloatUniform,
    maxSteps: uniform(160, "int") as UniformNode<"int", number>,
    fog: createSceneFog(),
  };
};

/**
 * Write a field and its constants into the uniforms.
 * @param uniforms The uniforms
 * @param field The field
 * @param constants Its constants
 * @example
 * ```tsx
 * import { type VaporField, type VaporConstants, writeVaporField, createVaporUniforms } from "@aeronautic/wing-vapor/nodes";
 *
 * declare const field: VaporField;
 * declare const constants: VaporConstants;
 *
 * writeVaporField(createVaporUniforms(), field, constants);
 * ```
 */
export const writeVaporField = (
  uniforms: VaporUniforms,
  field: VaporField,
  constants: VaporConstants,
) => {
  const all = { ...field, ...constants };

  for (const key of FIELD_KEYS) {
    uniforms.field[key].value = all[key];
  }
};

/**
 * Write what each ray is tested against, for the camera about to draw it.
 * @param uniforms The uniforms, their camera written
 * @param tubes The tubes round the vapour, from `vaporTubes`
 * @internal
 */
export const writeVaporBounds = (
  uniforms: VaporUniforms,
  tubes: VaporTubes,
) => {
  const { bounds, camera } = uniforms;
  const target = bounds.tubes.array as Vector4[];
  let count = 0;

  for (const tube of [...tubes.positive, ...tubes.negative, ...tubes.rest]) {
    writeTube(tube, camera.value, target, count * TUBE_VECTORS);
    count++;
  }

  bounds.positiveEnd.value = tubes.positive.length;
  bounds.negativeEnd.value = tubes.positive.length + tubes.negative.length;
  bounds.end.value = count;
};
