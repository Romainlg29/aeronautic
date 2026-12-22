import {
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Shape,
} from "three";
import type { Design, Planform } from "./designs";

const SKIN = new MeshStandardMaterial({
  color: "#c9ced6",
  metalness: 0.5,
  roughness: 0.4,
});

// An outline's (span, -aft) and its extrusion, onto the model's axes: flat,
// span along X and thickness along Y, or stood up as a fin, span its height
const FLAT = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1);
const UPRIGHT = new Matrix4().set(
  0,
  0,
  -1,
  0,
  1,
  0,
  0,
  0,
  0,
  -1,
  0,
  0,
  0,
  0,
  0,
  1,
);

/** An outline as a plate, centred on its thickness. */
const plate = (
  outline: Planform,
  thicknessMeters: number,
  orientation: Matrix4,
) => {
  const shape = new Shape();
  const [[span, aft], ...rest] = outline;

  shape.moveTo(span, -aft);

  for (const [nextSpan, nextAft] of rest) shape.lineTo(nextSpan, -nextAft);

  const geometry = new ExtrudeGeometry(shape, {
    depth: thicknessMeters,
    bevelEnabled: false,
  });

  geometry.translate(0, 0, -thicknessMeters / 2);
  geometry.applyMatrix4(orientation);

  return new Mesh(geometry, SKIN);
};

/** A half planform, mirrored across the centreline. */
const mirrored = (half: Planform): Planform => [
  ...half,
  ...half.map(([span, aft]): [number, number] => [-span, aft]).toReversed(),
];

/** A cylinder with a cone on its nose. */
const addBody = (model: Group, { nose, length, radius }: Design["body"]) => {
  const noseLength = radius * 3;
  const tubeLength = length - noseLength;
  const tube = new Mesh(
    new CylinderGeometry(radius, radius * 0.75, tubeLength, 32),
    SKIN,
  );
  const cone = new Mesh(new ConeGeometry(radius, noseLength, 32), SKIN);

  tube.rotation.x = Math.PI / 2;
  tube.position.z = nose + noseLength + tubeLength / 2;
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = nose + noseLength / 2;
  model.add(tube, cone);
};

/** Builds an aircraft from its design: a few primitives, no more. */
export const buildDesign = (design: Design) => {
  const { wing, tail, canard, fin, thicknessMeters, body } = design;
  const model = new Group();

  model.add(plate(mirrored(wing), thicknessMeters, FLAT));

  for (const half of [tail, canard]) {
    if (half) model.add(plate(mirrored(half), thicknessMeters * 0.6, FLAT));
  }

  if (fin) {
    const upright = plate(fin, thicknessMeters * 0.6, UPRIGHT);

    upright.position.y = body.radius * 0.6;
    model.add(upright);
  }

  addBody(model, body);

  return model;
};

/** Frees what `buildDesign` made. The skin is every model's. */
export const disposeDesign = (model: Group) =>
  model.traverse((node) => {
    if (node instanceof Mesh) (node as Mesh).geometry.dispose();
  });
