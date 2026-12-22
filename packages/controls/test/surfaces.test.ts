import { Box3, Group, type Object3D, Vector3 } from "three";
import { beforeAll, describe, expect, it } from "vitest";
import { loadFighter } from "./fixtures/fighter";
import { type ControlSurface } from "../src/surfaceTypes";
import { findSurfaces } from "../src/surfaces";
import { nameSide, surfaceKind } from "../src/surfaceNames";
import { poseSurface } from "../src/poseSurface";

const RADIANS_PER_DEGREE = Math.PI / 180;

/**
 * Where a part's geometry sits, in world space.
 * @param surface The part
 * @param value Posed at this
 * @returns The centre of its bounds
 */
const centreAt = (surface: ControlSurface, value: number): Vector3 => {
  poseSurface(surface, value);
  surface.node.updateWorldMatrix(true, true);

  const centre = new Box3()
    .setFromObject(surface.node)
    .getCenter(new Vector3());

  poseSurface(surface, surface.rest);
  surface.node.updateWorldMatrix(true, true);

  return centre;
};

/**
 * A part's hinge, in world space.
 * @param surface The part
 * @returns Its local X, in the world
 */
const hingeAxis = (surface: ControlSurface): Vector3 => {
  surface.node.updateWorldMatrix(true, false);

  return new Vector3(1, 0, 0).transformDirection(surface.node.matrixWorld);
};

/**
 * One panel of the fighter, taken off its rig and put in a model of its own
 * under a plain name, where it sat in the world.
 * @param scene The fighter
 * @param rigged The `CTRL_` node it hangs from
 * @param name What to call it
 * @returns The new model
 */
const unrigged = (scene: Object3D, rigged: string, name: string): Group => {
  scene.updateWorldMatrix(true, true);

  const panel = scene.getObjectByName(rigged)!.children[0].clone();

  panel.applyMatrix4(scene.getObjectByName(rigged)!.matrixWorld);
  panel.name = name;

  const root = new Group();
  const wing = new Group();

  wing.name = "Wing";
  wing.add(panel);
  root.add(wing);

  return root;
};

describe("surfaceKind", () => {
  it("tells the specific from the general", () => {
    expect(surfaceKind("Elevon_Outer_L")).toBe("elevon");
    expect(surfaceKind("CTRL_DragRudder_Upper_L dragRudders")).toBe(
      "dragRudder",
    );
    expect(surfaceKind("rudder.001")).toBe("rudder");
    expect(surfaceKind("LEFlap_Inner_R")).toBe("leadingEdgeFlap");
    expect(surfaceKind("Flap_L")).toBe("flap");
    expect(surfaceKind("SpeedBrake")).toBe("airbrake");
    expect(surfaceKind("CTRL_Gear_Nose_C_Steer gear")).toBe("other");
    expect(surfaceKind("CTRL_Btn_Throttle_01 throttle_grip")).toBe("other");
    expect(surfaceKind("CTRL_Throttle_C throttle")).toBe("throttleLever");
    expect(surfaceKind("Fuselage")).toBe("other");
  });
});

describe("nameSide", () => {
  it("reads the side from a name's separated letter or word", () => {
    expect(nameSide("CTRL_Elevon_Outer_L")).toBe("left");
    expect(nameSide("aileron.right")).toBe("right");
    expect(nameSide("CTRL_Gear_Nose_C_Fold")).toBe("centre");
    expect(nameSide("Rudder")).toBe(null);
    expect(nameSide("CTRL_Canopy")).toBe(null);
  });
});

describe("findSurfaces on a rigged model", () => {
  let scene: Object3D;
  let surfaces: ControlSurface[];

  const named = (name: string) =>
    surfaces.find((surface) => surface.name === name)!;

  beforeAll(async () => {
    scene = (await loadFighter()).scene;
    surfaces = findSurfaces(scene);
  });

  it("finds the rig's parts, and nothing by name", () => {
    const count = (kind: string) =>
      surfaces.filter((surface) => surface.kind === kind).length;

    expect(count("elevon")).toBe(4);
    expect(count("rudder")).toBe(2);
    expect(count("leadingEdgeFlap")).toBe(4);
    expect(count("airbrake")).toBe(2);
    expect(count("dragRudder")).toBe(4);
    expect(count("nozzlePitch")).toBe(2);
    expect(count("nozzleYaw")).toBe(2);
    expect(count("nozzlePetal")).toBe(56);
    expect(count("throttleLever")).toBe(1);

    expect(surfaces.every((surface) => surface.foundBy === "rig")).toBe(true);
  });

  it("reads each part's side, limits and extras", () => {
    const elevon = named("CTRL_Elevon_Outer_L");

    expect(elevon.side).toBe("left");
    expect(elevon.min).toBe(-30);
    expect(elevon.max).toBe(30);
    expect(elevon.positive).toBe("trailing_edge_down");

    expect(named("CTRL_Elevon_Inner_R").side).toBe("right");
    expect(named("CTRL_Throttle_C").extras.ab_detent).toBe(0.85);
    expect(named("CTRL_Throttle_C").scale).toBeCloseTo(40 * RADIANS_PER_DEGREE);
  });

  it("poses every part at its rest", () => {
    const door = named("CTRL_Door_MainGear_L");

    expect(door.rest).toBe(102);
    expect(door.node.quaternion.angleTo(door.baseQuaternion)).toBeCloseTo(
      102 * RADIANS_PER_DEGREE,
      4,
    );
  });

  it("moves a positive elevon trailing edge down, and a rudder trailing edge right", () => {
    for (const name of ["CTRL_Elevon_Outer_L", "CTRL_Elevon_Inner_R"]) {
      const surface = named(name);

      expect(centreAt(surface, 10).y).toBeLessThan(centreAt(surface, 0).y);
    }

    for (const name of ["CTRL_Rudder_L", "CTRL_Rudder_R"]) {
      const surface = named(name);

      // Right is +X in the fighter's world: it flies along -Z
      expect(centreAt(surface, 10).x).toBeGreaterThan(centreAt(surface, 0).x);
    }
  });

  it("slides a translation along its local X", () => {
    const oleo = named("CTRL_Gear_Main_L_Oleo");
    const start = oleo.node.position.clone();

    poseSurface(oleo, -0.2);

    const moved = oleo.node.position.clone().sub(start);

    expect(moved.length()).toBeCloseTo(0.2, 5);

    poseSurface(oleo, 0);
  });
});

describe("findSurfaces on a model with only names", () => {
  let scene: Object3D;

  beforeAll(async () => {
    scene = (await loadFighter()).scene;
  });

  it("fits an elevon's hinge to its geometry", () => {
    const root = unrigged(scene, "CTRL_Elevon_Outer_L", "Elevon_Outer_L");
    const [elevon] = findSurfaces(root);

    expect(elevon.kind).toBe("elevon");
    expect(elevon.foundBy).toBe("name");
    expect(elevon.side).toBe("left");

    // The rig's own hinge, up to its sense
    const rigged = new Vector3(0.85, 0.05, -0.52).normalize();

    expect(Math.abs(hingeAxis(elevon).dot(rigged))).toBeGreaterThan(0.98);

    // And turned so positive is trailing edge down
    expect(centreAt(elevon, 10).y).toBeLessThan(centreAt(elevon, 0).y);
  });

  it("puts the pivot in without moving the panel", () => {
    const root = unrigged(scene, "CTRL_Elevon_Outer_R", "Elevon_Outer_R");
    const panel = root.getObjectByName("Elevon_Outer_R")!;

    root.updateWorldMatrix(true, true);

    const before = new Box3().setFromObject(panel).getCenter(new Vector3());

    const [elevon] = findSurfaces(root);

    root.updateWorldMatrix(true, true);

    const after = new Box3().setFromObject(panel).getCenter(new Vector3());

    expect(after.distanceTo(before)).toBeLessThan(1e-4);
    expect(panel.parent).toBe(elevon.node);
    expect(elevon.node.parent!.name).toBe("Wing");
  });

  it("fits a rudder's hinge, and turns it trailing edge right", () => {
    const root = unrigged(scene, "CTRL_Rudder_L", "Rudder_L");
    const [rudder] = findSurfaces(root);

    expect(rudder.kind).toBe("rudder");

    const rigged = new Vector3(-0.59, 0.69, 0.42).normalize();

    expect(Math.abs(hingeAxis(rudder).dot(rigged))).toBeGreaterThan(0.97);
    expect(centreAt(rudder, 10).x).toBeGreaterThan(centreAt(rudder, 0).x);
  });

  it("fits a leading-edge flap along its aft edge, and turns it leading edge down", () => {
    const root = unrigged(scene, "CTRL_LEFlap_Outer_L", "LEFlap_Outer_L");
    const [flap] = findSurfaces(root);

    expect(flap.kind).toBe("leadingEdgeFlap");

    const rigged = new Vector3(-0.61, -0.03, 0.79).normalize();

    expect(Math.abs(hingeAxis(flap).dot(rigged))).toBeGreaterThan(0.97);
    expect(centreAt(flap, 10).y).toBeLessThan(centreAt(flap, 0).y);
  });

  it("leaves names alone when told to", () => {
    const root = unrigged(scene, "CTRL_Elevon_Outer_L", "Elevon_Outer_L");

    expect(findSurfaces(root, { names: false })).toHaveLength(0);
  });
});
