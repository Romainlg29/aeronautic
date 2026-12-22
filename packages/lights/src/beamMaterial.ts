import {
  sceneFogFactor,
  sceneViewZ,
  type FloatNode,
  type SceneBackdrop,
  type Vector2Node,
  type Vector3Node,
  type Vector4Node,
} from "@aeronautic/core";
import {
  Discard,
  Fn,
  If,
  Loop,
  abs,
  atan,
  cameraPosition,
  dot,
  exp,
  float,
  fract,
  length,
  max,
  min,
  normalize,
  positionView,
  positionWorld,
  pow,
  screenCoordinate,
  screenUV,
  select,
  sqrt,
  tan,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import {
  BackSide,
  CustomBlending,
  MeshBasicNodeMaterial,
  OneFactor,
  OneMinusSrcAlphaFactor,
  type Node,
} from "three/webgpu";
import type { BeamUniforms } from "./beamUniforms";

// A beam's light in the air
// See docs/design/lights.md

/** ln 10 */
const LN10 = Math.log(10);

/** The uniforms as the nodes they are */
type BeamNodes = {
  origin: Vector3Node;
  across: Vector3Node;
  up: Vector3Node;
  along: Vector3Node;
  tangents: Vector2Node;
  length: FloatNode;
  inverse: Vector2Node;
  intensity: Vector3Node;
  rayleigh: Vector3Node;
  aerosol: Vector3Node;
  albedo: FloatNode;
  asymmetry: FloatNode;
  lensMeters: FloatNode;
};

/** A ray in the lamp's frame: x across, y up, z along the beam */
type BeamRay = { origin: Vector3Node; direction: Vector3Node };

/** The stretch of a ray inside the beam, narrowed as it is found */
type Stretch = {
  start: ReturnType<FloatNode["toVar"]>;
  end: ReturnType<FloatNode["toVar"]>;
};

/** Where the samples are along the ray: t = closest + height tan θ */
type Samples = {
  closest: FloatNode;
  height: FloatNode;
  fromAngle: FloatNode;
  span: FloatNode;
};

/** A number kept off zero, so what divides by it stays finite */
const offZero = (value: FloatNode): FloatNode =>
  select(
    abs(value).lessThan(1e-6),
    select(value.greaterThanEqual(0), float(1e-6), float(-1e-6)),
    value,
  );

const inBeam = (vector: Vector3Node, beam: BeamNodes): Vector3Node =>
  vec3(dot(vector, beam.across), dot(vector, beam.up), dot(vector, beam.along));

/**
 * Keep the stretch between the lamp and the cone's end.
 * @param ray The ray
 * @param beam The beam
 * @param stretch What to narrow
 */
const clipToLength = (ray: BeamRay, beam: BeamNodes, stretch: Stretch) => {
  const slope = offZero(ray.direction.z);
  const atLamp = ray.origin.z.negate().div(slope);
  const atEnd = beam.length.sub(ray.origin.z).div(slope);

  stretch.start.assign(max(stretch.start, min(atLamp, atEnd)));
  stretch.end.assign(min(stretch.end, max(atLamp, atEnd)));
};

/**
 * The cone along the ray, (x/a)² + (y/b)² <= z², as a quadratic.
 * @param ray The ray
 * @param beam The beam
 * @returns Its terms, and what is under its root
 */
const coneQuadratic = (ray: BeamRay, beam: BeamNodes) => {
  const { origin, direction } = ray;
  const acrossScale = float(1).div(beam.tangents.x.mul(beam.tangents.x));
  const upScale = float(1).div(beam.tangents.y.mul(beam.tangents.y));
  const product = (left: Vector3Node, right: Vector3Node): FloatNode =>
    left.x
      .mul(right.x)
      .mul(acrossScale)
      .add(left.y.mul(right.y).mul(upScale))
      .sub(left.z.mul(right.z));

  const squared = offZero(product(direction, direction));
  const linear = product(origin, direction);

  return {
    squared,
    linear,
    discriminant: linear.mul(linear).sub(squared.mul(product(origin, origin))),
  };
};

/**
 * Keep the stretch inside the cone. Clipped to its length, only the forward
 * half is left, which a ray crosses in one piece, the half being convex.
 * @param ray The ray
 * @param beam The beam
 * @param stretch What to narrow
 */
const clipToCone = (ray: BeamRay, beam: BeamNodes, stretch: Stretch) => {
  const { start, end } = stretch;
  const { squared, linear, discriminant } = coneQuadratic(ray, beam);

  If(discriminant.lessThan(0), () => {
    // Never on the cone: wholly outside it, or wholly inside
    If(squared.greaterThan(0), () => {
      Discard();
    });
  }).Else(() => {
    const root = sqrt(discriminant);
    const first = linear.negate().sub(root).div(squared);
    const second = linear.negate().add(root).div(squared);
    const low = min(first, second);
    const high = max(first, second);

    If(squared.greaterThan(0), () => {
      start.assign(max(start, low));
      end.assign(min(end, high));
    }).Else(() => {
      // Inside beyond both roots: whichever piece the length left
      const firstEnd = min(end, low);

      If(firstEnd.greaterThan(start), () => {
        end.assign(firstEnd);
      }).Else(() => {
        start.assign(max(start, high));
      });
    });
  });

  If(end.lessThanEqual(start), () => {
    Discard();
  });
};

/**
 * Lay the samples evenly in the angle the lamp sees them at.
 * @param ray The ray
 * @param stretch Where it is inside the beam
 * @returns Where they go
 */
const spreadSamples = (ray: BeamRay, stretch: Stretch): Samples => {
  const closest = dot(ray.origin, ray.direction).negate();
  const height = max(length(ray.origin.add(ray.direction.mul(closest))), 1e-3);
  const fromAngle = atan(stretch.start.sub(closest).div(height));
  const toAngle = atan(stretch.end.sub(closest).div(height));

  return { closest, height, fromAngle, span: toAngle.sub(fromAngle) };
};

/** A different offset each pixel, so the samples' steps dither away */
const pixelJitter = (): FloatNode =>
  fract(
    fract(dot(screenCoordinate, vec2(0.06711056, 0.00583715))).mul(52.9829189),
  );

/**
 * How much of the light the air scatters back along the ray, by the
 * molecules and by the haze.
 * @param cosine Of the angle it turns through
 * @param beam The beam, for the air it is in
 * @returns Per metre and steradian
 */
const scattering = (cosine: FloatNode, beam: BeamNodes): Vector3Node => {
  const { asymmetry } = beam;
  const asymmetry2 = asymmetry.mul(asymmetry);
  const rayleighPhase = cosine
    .mul(cosine)
    .add(1)
    .mul(3 / (16 * Math.PI));
  const hazePhase = float(1)
    .sub(asymmetry2)
    .div(
      pow(asymmetry2.add(1).sub(asymmetry.mul(2).mul(cosine)), 1.5).mul(
        4 * Math.PI,
      ),
    );

  return beam.rayleigh
    .mul(rayleighPhase)
    .add(beam.aerosol.mul(beam.albedo).mul(hazePhase));
};

/**
 * The lamp's intensity towards a point, as a share of its peak.
 * @param point The point, in the lamp's frame
 * @param beam The beam
 * @returns 0 to 1
 */
const beamShare = (point: Vector3Node, beam: BeamNodes): FloatNode => {
  const across = atan(point.x, point.z).mul(beam.inverse.x);
  const up = atan(point.y, point.z).mul(beam.inverse.y);

  return select(
    point.z.greaterThan(0),
    exp(across.mul(across).add(up.mul(up)).mul(-LN10)),
    float(0),
  );
};

/**
 * Sum the light the air sends back along the ray.
 * @param ray The ray
 * @param beam The beam
 * @param samples Where they are
 * @param steps How many
 * @returns The light, before the lamp's intensity
 */
const sumLight = (
  ray: BeamRay,
  beam: BeamNodes,
  samples: Samples,
  steps: number,
): Vector3Node => {
  const { closest, height, fromAngle, span } = samples;
  const jitter = pixelJitter();
  const total = beam.rayleigh.add(beam.aerosol);
  const light = vec3(0).toVar();

  Loop(steps, ({ i }: { i: Node<"int"> }) => {
    const angle = fromAngle.add(span.mul(float(i).add(jitter).div(steps)));
    const alongRay = closest.add(height.mul(tan(angle)));
    const point = ray.origin.add(ray.direction.mul(alongRay));
    const distance2 = max(
      dot(point, point),
      beam.lensMeters.mul(beam.lensMeters),
    );
    const distance = sqrt(distance2);
    const cosine = dot(point, ray.direction.negate()).div(distance);

    // Dimmed on the way out from the lamp and back to the eye
    const kept = exp(total.mul(distance.add(alongRay)).negate());

    // The sample's share of the ray: dt = (h² + (t - tc)²) dθ / h
    const offset = alongRay.sub(closest);
    const step = span
      .mul(height.mul(height).add(offset.mul(offset)))
      .div(height)
      .div(steps);

    light.addAssign(
      scattering(cosine, beam)
        .mul(kept)
        .mul(beamShare(point, beam).div(distance2).mul(step)),
    );
  });

  return light;
};

/**
 * A beam's material: its light in the air, summed along each ray.
 * @param options Its uniforms, how many samples, and the scene's depth if
 *   drawn in a pass of its own
 * @returns The material
 * @internal
 */
export const createBeamMaterial = (options: {
  uniforms: BeamUniforms;
  steps: number;
  backdrop?: SceneBackdrop;
}): MeshBasicNodeMaterial => {
  const { uniforms, steps, backdrop } = options;
  const beam = uniforms as unknown as BeamNodes;

  // Its back faces, so a camera inside the cone still draws it, its light
  // added over what is behind
  const material = new MeshBasicNodeMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    side: BackSide,
    fog: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendSrcAlpha: OneFactor,
    blendDstAlpha: OneMinusSrcAlphaFactor,
  });

  material.fragmentNode = Fn(() => {
    const direction = normalize(positionWorld.sub(cameraPosition));
    const ray: BeamRay = {
      origin: inBeam(cameraPosition.sub(beam.origin), beam),
      direction: inBeam(direction, beam),
    };

    // Up to the opaque scene
    const depthPerMeter = max(normalize(positionView).z.negate(), 1e-6);
    const sceneEnd = sceneViewZ(backdrop?.depth.sample(screenUV))
      .negate()
      .div(depthPerMeter);
    const stretch = { start: float(0).toVar(), end: sceneEnd.toVar() };

    clipToLength(ray, beam, stretch);
    clipToCone(ray, beam, stretch);

    const light = sumLight(ray, beam, spreadSamples(ray, stretch), steps);

    // The scene's fog, at the stretch's middle
    const fog = sceneFogFactor(
      uniforms.fog,
      stretch.start.add(stretch.end).mul(0.5).mul(depthPerMeter),
    );

    return vec4(light.mul(beam.intensity).mul(fog.oneMinus()), 0);
  })() as unknown as Vector4Node;

  return material;
};
