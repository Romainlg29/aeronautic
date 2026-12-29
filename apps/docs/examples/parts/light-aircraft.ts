import { createAircraft, type PropellerInput } from "@aeronautic/flight-model";
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Vector2,
  type Vector3Tuple,
} from "three";

// A four-seater with a high wing, about its centre of mass. Its shape is what
// flies it: the flight model measures these meshes

const WHITE = new MeshStandardMaterial({ color: "#a9a8a2", roughness: 0.45 });
const RED = new MeshStandardMaterial({ color: "#9c2f28", roughness: 0.45 });
const GLASS = new MeshStandardMaterial({ color: "#141b22", roughness: 0.12 });
const DARK = new MeshStandardMaterial({ color: "#1b1d20", roughness: 0.8 });

/** The body's half-width along its length, nose first, metres. */
const BODY = [
  [0, -2.35],
  [0.36, -2.3],
  [0.52, -1.9],
  [0.6, -0.9],
  [0.62, 0.6],
  [0.5, 1.9],
  [0.28, 3.6],
  [0.12, 5.2],
  [0, 5.25],
].map(([radius, along]) => new Vector2(radius, along));

/** The propeller: 230 horsepower at 2400 turns a minute. */
export const PROPELLER = {
  at: [0, 0, -2.45],
  radiusMeters: 1.04,
  blades: 2,
  chordMeters: 0.156,
  twistRadians: 0.45,
  maxPowerWatts: 172_000,
  rotorSpeedRadiansPerSecond: 251,
} as const satisfies PropellerInput;

const WHEEL_RADIUS_METERS = 0.2;

/** Where its axles are: the nose's, then the main ones. */
const WHEELS: Vector3Tuple[] = [
  [0, -1.1, -1.4],
  [-1.3, -1.1, 0.45],
  [1.3, -1.1, 0.45],
];

/** What stands under it is not its shape: it isn't measured. */
const GEAR = "gear";

const box = (size: Vector3Tuple, at: Vector3Tuple, material = WHITE): Mesh => {
  const mesh = new Mesh(new BoxGeometry(...size), material);

  mesh.position.set(...at);

  return mesh;
};

const addGear = (model: Group) => {
  const gear = new Group();

  gear.name = GEAR;

  for (const [x, y, z] of WHEELS) {
    const tire = new Mesh(
      new CylinderGeometry(WHEEL_RADIUS_METERS, WHEEL_RADIUS_METERS, 0.15, 24),
      DARK,
    );
    const leg = box([0.07, 0.9, 0.12], [x * 0.7, y + 0.4, z], WHITE);

    tire.rotation.z = Math.PI / 2;
    tire.position.set(x, y, z);
    leg.rotation.z = Math.sign(x) * 0.85;
    gear.add(tire, leg);
  }

  model.add(gear);
};

/** The aircraft's meshes, nose along -Z, but for the propeller. */
export const buildLightAircraft = (): Group => {
  const model = new Group();
  const body = new Mesh(new LatheGeometry(BODY, 32), WHITE);
  const cabin = box([1.12, 0.42, 1.8], [0, 0.43, -0.15], GLASS);

  body.rotation.x = Math.PI / 2;
  body.scale.z = 1.15;
  cabin.rotation.x = 0.05;

  model.add(
    body,
    cabin,
    box([11, 0.17, 1.48], [0, 0.72, 0.25]),
    box([0.9, 0.175, 1.485], [-5.1, 0.72, 0.25], RED),
    box([0.9, 0.175, 1.485], [5.1, 0.72, 0.25], RED),
    box([3.5, 0.08, 0.95], [0, 0.1, 4.8]),
    box([0.09, 1.45, 1.05], [0, 0.85, 4.8], RED),
  );
  addGear(model);
  model.updateMatrixWorld();

  return model;
};

const isPartOf = (object: Object3D, name: string): boolean =>
  object.name === name ||
  (object.parent !== null && isPartOf(object.parent, name));

/** The same as what flies: its wings off the meshes, its pull the blades'. */
export const flyLightAircraft = (model: Object3D) =>
  createAircraft(model, {
    massKilograms: 1300,
    skinFriction: 0.006,
    leadingEdgeSharpness: 0,
    propellers: [PROPELLER],
    wheels: WHEELS.map((at) => ({ at, radiusMeters: WHEEL_RADIUS_METERS })),
    limits: {
      maxLoadFactor: 3.8,
      minLoadFactor: -1.5,
      maxAngleOfAttackRadians: 0.26,
      rollRateRadiansPerSecond: 1,
    },
    filter: (mesh) => !isPartOf(mesh, GEAR),
  });
