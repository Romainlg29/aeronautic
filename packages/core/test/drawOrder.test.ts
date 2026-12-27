import {
  BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Vector3,
} from "three";
import { describe, expect, it } from "vitest";
import { DepthSort } from "../src/DepthSort";
import { SeenMiddle, sortFrom } from "../src/drawOrder";

/** Where three will sort the mesh from, once it has updated the matrices. */
const sortedFrom = (mesh: Mesh) => {
  mesh.parent?.updateMatrixWorld();

  return mesh.geometry
    .boundingSphere!.center.clone()
    .applyMatrix4(mesh.matrixWorld);
};

describe("sortFrom", () => {
  it("is where it was told, on a parent that is moved and turned", () => {
    const parent = new Group();
    const mesh = new Mesh(new BufferGeometry());
    const middle = new Vector3(3, 40, -500);

    parent.position.set(100, 20, -7);
    parent.rotation.set(0.3, 1.2, -0.4);
    parent.add(mesh);
    parent.updateMatrixWorld();

    // As an effect does to draw in the camera's view
    mesh.matrixWorld.copy(new Matrix4().makeTranslation(9, 9, 9));
    sortFrom(mesh, middle);

    expect(sortedFrom(mesh).distanceTo(middle)).toBeCloseTo(0, 6);
  });

  it("reads a mesh that places itself by its own matrix", () => {
    const mesh = new Mesh(new BufferGeometry());
    const middle = new Vector3(3, 40, -500);

    mesh.matrixWorldAutoUpdate = false;
    mesh.matrixWorld.makeTranslation(9, 9, 9);
    sortFrom(mesh, middle);

    expect(sortedFrom(mesh).distanceTo(middle)).toBeCloseTo(0, 6);
  });
});

describe("SeenMiddle", () => {
  it("leans to what looks big", () => {
    const camera = new PerspectiveCamera();
    const mesh = new Mesh(new BufferGeometry());
    const middle = new SeenMiddle();

    middle.begin();
    middle.add(0, 0, -10, 1);
    middle.add(0, 0, -1000, 1);
    middle.sort(mesh, camera.matrixWorld);

    expect(sortedFrom(mesh).z).toBeCloseTo(-10, 0);
  });

  it("sorts several meshes from the same place", () => {
    const cameraWorld = new Matrix4().makeTranslation(5, 0, 100);
    const meshes = [0, 1, 2].map(() => new Mesh(new BufferGeometry()));
    const middle = new SeenMiddle();

    middle.begin();
    middle.add(0, 0, -10, 1);
    middle.add(0, 0, -20, 1);
    for (const mesh of meshes) middle.sort(mesh, cameraWorld);

    for (const mesh of meshes) {
      expect(sortedFrom(mesh).distanceTo(sortedFrom(meshes[0]))).toBe(0);
      expect(sortedFrom(mesh).z).toBeCloseTo(88, 0);
    }
  });

  it("leaves a mesh with nothing in it alone", () => {
    const mesh = new Mesh(new BufferGeometry());
    const middle = new SeenMiddle();

    sortFrom(mesh, new Vector3(1, 2, 3));
    middle.begin();
    middle.sort(mesh, new Matrix4());

    expect(sortedFrom(mesh).toArray()).toEqual([1, 2, 3]);
  });
});

describe("DepthSort", () => {
  it("lines them up from the farthest, whatever their index", () => {
    const sort = new DepthSort(8);

    sort.begin();
    sort.add(7, 5);
    sort.add(2, 80);
    sort.add(0, 12.5);
    sort.end();

    expect([sort.at(0), sort.at(1), sort.at(2)]).toEqual([2, 0, 7]);
  });

  it("forgets the last frame's", () => {
    const sort = new DepthSort(8);

    sort.begin();
    sort.add(1, 900);
    sort.add(2, 800);
    sort.end();
    sort.begin();
    sort.add(3, 1);
    sort.end();

    expect(sort.count).toBe(1);
    expect(sort.at(0)).toBe(3);
  });
});
