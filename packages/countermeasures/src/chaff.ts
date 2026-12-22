import { BufferGeometry, Float32BufferAttribute } from "three";
import {
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from "three/webgpu";
import {
  Fn,
  If,
  Loop,
  attribute,
  cos,
  exp,
  float,
  hash,
  log,
  max,
  screenCoordinate,
  select,
  sqrt,
  vec4,
} from "three/tsl";
import {
  STANDARD_GRAVITY,
  type Vector3Node,
  type Vector4Node,
  type FloatNode,
  type SceneBackdrop,
} from "@aeronautic/core";
import { unlessHidden } from "./hidden";

// Chaff: a cartridge of dipoles
// See docs/design/countermeasures.md

/**
 * A chaff cartridge's payload.
 */
export type Chaff = {
  /** All its dipoles, end to end, metres */
  dipoleLengthMeters: number;

  /** One dipole's diameter, its coating included, metres */
  dipoleDiameterMeters: number;

  /** A typical dipole's length, metres: the cuts' geometric mean */
  cutLengthMeters: number;

  /** The aluminised glass's density, kg/m³ */
  densityKilogramsPerCubicMeter: number;

  /** The share of the light falling on a dipole its aluminium reflects */
  reflectance: number;

  /** What the cartridge throws the payload out at, m/s. An estimate */
  ejectionMetersPerSecond: number;

  /** How long the airstream takes to tear it into a cloud, seconds */
  bloomTimeSeconds: number;

  /** The cloud then, across and along its path, ±2σ, metres */
  bloomWidthMeters: number;
  bloomLengthMeters: number;

  /** The airspeed that length is at, m/s: it is laid over its path */
  bloomAtMetersPerSecond: number;
};

/**
 * Chaff payloads by name.
 *
 * The RR-178's 88,775 m of aluminised glass, a mil thick, cut for 2 to 20 GHz:
 * 117 g of it. The throw is taken as the flare's: an estimate.
 */
export const CHAFF = {
  rr178: {
    dipoleLengthMeters: 88_775,
    dipoleDiameterMeters: 25.4e-6,
    cutLengthMeters: 0.024,
    densityKilogramsPerCubicMeter: 2600,
    reflectance: 0.91,
    ejectionMetersPerSecond: 30.3,
    bloomTimeSeconds: 0.2,
    bloomWidthMeters: 1.75,
    bloomLengthMeters: 11,
    bloomAtMetersPerSecond: 244,
  },
} as const satisfies Record<string, Chaff>;

/** A chaff payload's name */
export type ChaffName = keyof typeof CHAFF;

/**
 * Corners of each cloud's quad: two triangles
 * @internal
 */
export const CHAFF_VERTICES = 6;

/**
 * The quad's half width, in σ: all but a hundredth of the cloud in it
 * @internal
 */
export const CHAFF_SIGMAS = 3;

/**
 * The sun's angular radius, radians: 0.267°
 */
export const SUN_RADIUS_RADIANS = 4.65e-3;

/**
 * The most tilt `mirrorDensity`'s small-angle form is taken for: within
 * 2 % of the light the fibres send out
 */
const MAX_TILT_RADIANS = 0.2;

/** Past this many glints a pixel, their count is drawn as a normal's */
const POISSON_NORMAL = 12;

/**
 * The payload's mass.
 * @param chaff The payload
 * @returns kg
 * @example
 * ```tsx
 * import { CHAFF } from "@aeronautic/countermeasures";
 * import { chaffMass } from "@aeronautic/countermeasures/physics";
 *
 * const result = chaffMass(CHAFF.rr178);
 *
 * console.log(result);
 * ```
 */
export const chaffMass = (chaff: Chaff): number =>
  ((Math.PI * chaff.dipoleDiameterMeters ** 2) / 4) *
  chaff.dipoleLengthMeters *
  chaff.densityKilogramsPerCubicMeter;

/**
 * How many dipoles it holds.
 * @param chaff The payload
 * @returns Their number, of the typical cut
 * @example
 * ```tsx
 * import { CHAFF } from "@aeronautic/countermeasures";
 * import { dipoleCount } from "@aeronautic/countermeasures/physics";
 *
 * const result = dipoleCount(CHAFF.rr178);
 *
 * console.log(result);
 * ```
 */
export const dipoleCount = (chaff: Chaff): number =>
  chaff.dipoleLengthMeters / chaff.cutLengthMeters;

/**
 * The light all its dipoles stop: their shadow, a quarter of their surface
 * over every orientation, as any convex body's.
 * @param chaff The payload
 * @returns m²
 * @example
 * ```tsx
 * import { CHAFF } from "@aeronautic/countermeasures";
 * import { chaffCrossSection } from "@aeronautic/countermeasures/physics";
 *
 * const result = chaffCrossSection(CHAFF.rr178);
 *
 * console.log(result);
 * ```
 */
export const chaffCrossSection = (chaff: Chaff): number =>
  (Math.PI * chaff.dipoleDiameterMeters * chaff.dipoleLengthMeters) / 4;

/**
 * The air's dynamic viscosity, Sutherland's law.
 * @param temperatureKelvin The air's temperature
 * @returns Pa·s
 * @example
 * ```tsx
 * import { airViscosity } from "@aeronautic/countermeasures/physics";
 *
 * const result = airViscosity(288);
 *
 * console.log(result);
 * ```
 */
export const airViscosity = (temperatureKelvin: number): number =>
  (1.458e-6 * temperatureKelvin ** 1.5) / (temperatureKelvin + 110.4);

/**
 * How fast a dipole falls once the air has it, broadside: a cylinder in Oseen's
 * flow, with Lamb's drag against its weight. Gives 0.18 m/s at sea level and
 * 0.28 at 40,000 ft, as measured (Stine, 1980).
 * @param chaff The payload
 * @param temperatureKelvin The air's temperature
 * @param densityKilogramsPerCubicMeter The air's density
 * @returns m/s
 * @example
 * ```tsx
 * import { CHAFF } from "@aeronautic/countermeasures";
 * import { chaffFallSpeed } from "@aeronautic/countermeasures/physics";
 *
 * const result = chaffFallSpeed(CHAFF.rr178, 288, 1.225);
 *
 * console.log(result);
 * ```
 */
export const chaffFallSpeed = (
  chaff: Chaff,
  temperatureKelvin: number,
  densityKilogramsPerCubicMeter: number,
): number => {
  const diameter = chaff.dipoleDiameterMeters;
  const mu = airViscosity(temperatureKelvin);
  const weight =
    (chaff.densityKilogramsPerCubicMeter *
      STANDARD_GRAVITY *
      diameter *
      diameter) /
    (16 * mu);
  let speed = weight;

  // The drag goes with the speed but through a logarithm: a few steps settle it
  for (let step = 0; step < 16; step++) {
    const reynolds = Math.max(
      (densityKilogramsPerCubicMeter * speed * diameter) / mu,
      1e-9,
    );

    speed = weight * Math.max(0.5 - 0.5772 + Math.log(8 / reynolds), 1);
  }

  return speed;
};

/**
 * How fast the air's turbulence turns a dipole: eddies its own size turn it,
 * at (ε / L²)^⅓, as rods in the inertial range tumble (Parsa et al., PRL
 * 2012). Its order-one constant taken as 1: an estimate.
 * @param chaff The payload
 * @param turbulenceSquareMetersPerCubicSecond The air's dissipation rate
 * @returns rad/s
 * @example
 * ```tsx
 * import { CHAFF } from "@aeronautic/countermeasures";
 * import { dipoleTumbleRate } from "@aeronautic/countermeasures/physics";
 *
 * const result = dipoleTumbleRate(CHAFF.rr178, 1e-3);
 *
 * console.log(result);
 * ```
 */
export const dipoleTumbleRate = (
  chaff: Chaff,
  turbulenceSquareMetersPerCubicSecond: number,
): number =>
  Math.cbrt(turbulenceSquareMetersPerCubicSecond / chaff.cutLengthMeters ** 2);

/**
 * The air chaff falls through.
 * @internal
 */
export type ChaffAir = {
  temperatureKelvin: number;
  densityKilogramsPerCubicMeter: number;

  /** Its turbulence's dissipation rate */
  turbulenceSquareMetersPerCubicSecond: number;
};

/**
 * How far from level the fibres lie once the cloud has bloomed: a falling rod's
 * own wake turns it broadside (Khayat and Cox, 1989), while the air's eddies
 * shake it. The theory's order-one constant is taken as 1, an estimate.
 * @param chaff The payload
 * @param fallMetersPerSecond How fast it falls
 * @param air The air it falls through
 * @returns The tilt's standard deviation, radians
 * @example
 * ```tsx
 * import { CHAFF } from "@aeronautic/countermeasures";
 * import { type ChaffAir, dipoleTilt } from "@aeronautic/countermeasures/physics";
 *
 * declare const air: ChaffAir;
 *
 * const result = dipoleTilt(CHAFF.rr178, 0.3, air);
 *
 * console.log(result);
 * ```
 */
export const dipoleTilt = (
  chaff: Chaff,
  fallMetersPerSecond: number,
  air: ChaffAir,
): number => {
  const {
    temperatureKelvin,
    densityKilogramsPerCubicMeter,
    turbulenceSquareMetersPerCubicSecond,
  } = air;
  const righting =
    (densityKilogramsPerCubicMeter *
      fallMetersPerSecond *
      fallMetersPerSecond) /
    (airViscosity(temperatureKelvin) *
      Math.log(chaff.cutLengthMeters / chaff.dipoleDiameterMeters));

  return Math.min(
    Math.sqrt(
      dipoleTumbleRate(chaff, turbulenceSquareMetersPerCubicSecond) /
        Math.max(2 * righting, 1e-9),
    ),
    MAX_TILT_RADIANS,
  );
};

/**
 * e^-z I₀(z), the modified Bessel function scaled (Abramowitz and Stegun
 * 9.8.1 and 9.8.2).
 */
const scaledBesselI0 = (z: number): number => {
  const ratio = z / 3.75;

  if (ratio <= 1) {
    const t2 = ratio * ratio;

    return (
      Math.exp(-z) *
      (1 +
        t2 *
          (3.5156229 +
            t2 *
              (3.0899424 +
                t2 *
                  (1.2067492 +
                    t2 * (0.2659732 + t2 * (0.0360768 + t2 * 0.0045813))))))
    );
  }

  const inverse = 1 / ratio;

  return (
    (0.39894228 +
      inverse *
        (0.01328592 +
          inverse *
            (0.00225319 +
              inverse *
                (-0.00157565 +
                  inverse *
                    (0.00916281 +
                      inverse *
                        (-0.02057706 +
                          inverse *
                            (0.02635537 +
                              inverse *
                                (-0.01647633 + inverse * 0.00392377)))))))) /
    Math.sqrt(z)
  );
};

/**
 * The density of the fibres' axes square to a direction h: how much of the
 * cloud's mirror faces h, and so the light it sends the eye. Axes turned every
 * way give ½; level ones many times more near the vertical.
 * The tilt is taken small, up to `MAX_TILT_RADIANS`.
 * @param level The share of the fibres level, 0 to 1
 * @param tiltRadians Their tilt's standard deviation
 * @param hY The vertical part of h, -1 to 1
 * @returns Per unit of a · h
 * @example
 * ```tsx
 * import { mirrorDensity } from "@aeronautic/countermeasures/physics";
 *
 * const result = mirrorDensity(3, 0.2, 0.5);
 *
 * console.log(result);
 * ```
 */
export const mirrorDensity = (
  level: number,
  tiltRadians: number,
  hY: number,
): number => {
  const sine = Math.max(Math.abs(hY), 1e-6);
  const cot2 = Math.max(1 - sine * sine, 0) / (sine * sine);
  const sigma = Math.max(tiltRadians, 1e-4);
  const levelled =
    scaledBesselI0(cot2 / (4 * sigma * sigma)) /
    (sigma * Math.sqrt(2 * Math.PI) * sine);

  return (1 - level) * 0.5 + level * levelled;
};

/**
 * How much more light the fibres stop seen along v than turned every way:
 * a level fibre shows d L |sin| of its angle to v, so seen from above it
 * shows all of itself, 4/π of its every-way mean, and seen edge on 8/π² of
 * it: (8/π²) E(1 − vY²), E the complete elliptic integral (Abramowitz and
 * Stegun 17.3.36).
 * @param level The share of the fibres level, 0 to 1
 * @param vY The vertical part of the view, -1 to 1
 * @returns The factor on the every-way shadow
 * @example
 * ```tsx
 * import { levelShadow } from "@aeronautic/countermeasures/physics";
 *
 * const result = levelShadow(3, 0.5);
 *
 * console.log(result);
 * ```
 */
export const levelShadow = (level: number, vY: number): number => {
  const m1 = Math.min(vY * vY, 1);
  const elliptic =
    1 +
    m1 * (0.4630151 + m1 * 0.1077812) +
    (m1 > 0 ? m1 * (0.2452727 + m1 * 0.0412496) * Math.log(1 / m1) : 0);

  return 1 - level + (level * 8 * elliptic) / (Math.PI * Math.PI);
};

/**
 * The share of a cloud's dipoles that glint to the eye over a frame. A
 * mirror cylinder sends a source's light on a cone round its axis, so the
 * eye sees it when the axis is square to h, half way between the source and
 * the eye, within the source's radius over |s + v|: 2 x times the axes'
 * density square to h, `mirrorDensity`, for that bound x. Turning, each
 * fibre sweeps through more of them over the frame.
 * @param radiusRadians The source's angular radius from the cloud
 * @param halfLength |s + v|, the source's and the eye's directions summed
 * @param sweepRadians How far the fibres turn against h over the frame
 * @param density The axes' density square to h: ½ for every way
 * @returns 0 to 1
 * @example
 * ```tsx
 * import { glintShare } from "@aeronautic/countermeasures/physics";
 *
 * const result = glintShare(0.02, 1, 0.1);
 *
 * console.log(result);
 * ```
 */
export const glintShare = (
  radiusRadians: number,
  halfLength: number,
  sweepRadians: number,
  density = 0.5,
): number =>
  Math.min(
    2 * density * (radiusRadians / Math.max(halfLength, 1e-6) + sweepRadians),
    1,
  );

/**
 * How far the cloud has bloomed, 0 to 1: the airstream tears off less as
 * the packet slows.
 * @param chaff The payload
 * @param ageSeconds How long since it left
 * @returns Its share of its bloomed size
 * @example
 * ```tsx
 * import { CHAFF } from "@aeronautic/countermeasures";
 * import { chaffBloom } from "@aeronautic/countermeasures/physics";
 *
 * const result = chaffBloom(CHAFF.rr178, 0.1);
 *
 * console.log(result);
 * ```
 */
export const chaffBloom = (chaff: Chaff, ageSeconds: number): number => {
  const left =
    1 - Math.min(Math.max(ageSeconds / chaff.bloomTimeSeconds, 0), 1);

  return 1 - left * left;
};

/**
 * The chaff's quads, rewritten each frame.
 * @param count How many clouds
 * @returns The geometry: positions in the group's frame, the light each
 * cloud scatters from the sky, the light it glints from the sun and the
 * flares with a seed for them, and where on it each corner is with its
 * depth and the glints a pixel holds for each unit of it
 * @internal
 */
export const createChaffGeometry = (count: number): BufferGeometry => {
  const geometry = new BufferGeometry();
  const vertices = Math.max(count, 1) * CHAFF_VERTICES;

  for (const [name, size] of [
    ["position", 3],
    ["color", 3],
    ["glint", 4],
    ["chaff", 4],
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
 * How many glints fall in a pixel: Poisson's count for the mean given,
 * summed term by term while it is small, a normal's past that.
 */
const glintCount = Fn(
  ([mean, first, second]: [FloatNode, FloatNode, FloatNode]) => {
    const term = exp(mean.negate()).toVar();
    const sum = term.toVar();
    const count = float(0).toVar();

    Loop(POISSON_NORMAL * 2, () => {
      If(first.greaterThan(sum), () => {
        count.addAssign(1);
        term.mulAssign(mean.div(count));
        sum.addAssign(term);
      });
    });

    // Box and Muller's normal from the two
    const normal = sqrt(log(max(first, 1e-7)).mul(-2)).mul(
      cos(second.mul(2 * Math.PI)),
    );

    return select(
      mean.greaterThan(POISSON_NORMAL),
      max(mean.add(sqrt(mean).mul(normal)), 0),
      count,
    );
  },
);

/**
 * The chaff's material: its depth a Gaussian across both its axes, the
 * light it scatters shown as much as it hides what is behind, its glints
 * counted pixel by pixel.
 * @param backdrop The opaque scene, when drawn in core's volume pass
 * @returns The material
 * @internal
 */
export const createChaffMaterial = (
  backdrop?: SceneBackdrop,
): MeshBasicNodeMaterial => {
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    fog: false,
  });

  const chaff = attribute("chaff", "vec4") as unknown as Vector4Node;
  const glint = attribute("glint", "vec4") as unknown as Vector4Node;
  const sigmaX = chaff.x.mul(CHAFF_SIGMAS);
  const sigmaY = chaff.y.mul(CHAFF_SIGMAS);
  const tau = chaff.z.mul(
    exp(sigmaX.mul(sigmaX).add(sigmaY.mul(sigmaY)).mul(-0.5)),
  );
  const alpha = float(1).sub(exp(tau.negate()));

  // A seed for each pixel, cloud and step of the clock
  const seed = screenCoordinate.x
    .toUint()
    .add(screenCoordinate.y.toUint().mul(7919))
    .add(glint.w.toUint().mul(2654435761));
  const mean = tau.mul(chaff.w);
  const count = glintCount(mean, hash(seed), hash(seed.bitXor(0x5bd1e995)));

  material.fragmentNode = unlessHidden(
    vec4(
      (attribute("color", "vec3") as unknown as Vector3Node)
        .add(glint.xyz.mul(count.div(max(mean, 1e-12))))
        .mul(alpha),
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
