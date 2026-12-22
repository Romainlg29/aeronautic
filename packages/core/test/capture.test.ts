import { describe, expect, it } from "vitest";
import {
  BoxGeometry,
  BufferGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  Vector3,
} from "three";
import {
  canonicalFrame,
  captureViews,
  collectTriangleSteps,
  collectTriangles,
  depthViews,
} from "../src/capture";

describe("canonicalFrame", () => {
  it("turns forward into -x and keeps up up", () => {
    const frame = canonicalFrame({ forward: [0, 0, -1], up: [0, 1, 0] });

    // The canonical x axis, aft, lands on the object's +Z
    expect(new Vector3(1, 0, 0).applyMatrix4(frame).z).toBeCloseTo(1);
    expect(new Vector3(0, 1, 0).applyMatrix4(frame).y).toBeCloseTo(1);
  });
});

describe("depthViews", () => {
  it("sees a box's faces from every side", () => {
    const box = new Mesh(new BoxGeometry(4, 2, 1));

    box.position.set(1, 0, 0);

    const holder = new Group().add(box);

    // Flying along -X, so the canonical frame is the object's own
    const views = captureViews(holder, {
      forward: [-1, 0, 0],
      resolution: 64,
    });

    const centre = (view: typeof views.top) => {
      const column = Math.floor(view.width / 2);
      const row = Math.floor(view.height / 2);

      return [
        view.near[row * view.width + column],
        view.far[row * view.width + column],
      ];
    };

    expect(centre(views.top)[0]).toBeCloseTo(-1, 3);
    expect(centre(views.top)[1]).toBeCloseTo(1, 3);
    expect(centre(views.front)[0]).toBeCloseTo(-1, 3);
    expect(centre(views.front)[1]).toBeCloseTo(3, 3);
    expect(centre(views.side)[0]).toBeCloseTo(-0.5, 3);
    expect(views.min[0]).toBeCloseTo(-1);
    expect(views.max[0]).toBeCloseTo(3);
  });

  it("leaves empty pixels empty", () => {
    const holder = new Group().add(new Mesh(new BoxGeometry(1, 1, 1)));
    const { top } = captureViews(holder, { forward: [-1, 0, 0] });

    expect(Number.isNaN(top.near[0])).toBe(true);
  });
});

describe("depthViews, filled in and filtered", () => {
  it("does not lose a plate seen edge on", () => {
    // A flat plate in the plane y = 0: from ahead it is a line one pixel high
    const plate = new BufferGeometry();

    plate.setAttribute(
      "position",
      new Float32BufferAttribute(
        [0, 0, -3, 2, 0, -3, 2, 0, 3, 0, 0, -3, 2, 0, 3, 0, 0, 3],
        3,
      ),
    );

    const { front } = depthViews(
      collectTriangles(new Group().add(new Mesh(plate)), {
        forward: [-1, 0, 0],
      }),
      32,
    );

    const hit = Array.from(front.near).filter((depth) => !Number.isNaN(depth));

    expect(hit.length).toBeGreaterThan(10);
    expect(Math.min(...hit)).toBeCloseTo(0);
  });

  it("leaves out hidden meshes, or what the filter says", () => {
    const shown = new Mesh(new BoxGeometry(1, 1, 1));
    const hidden = new Mesh(new BoxGeometry(1, 1, 1));

    hidden.position.set(10, 0, 0);
    hidden.visible = false;

    const holder = new Group().add(shown, hidden);

    expect(collectTriangles(holder).length).toBe(12 * 9);
    expect(
      collectTriangles(holder, { filter: (mesh) => mesh !== shown }).length,
    ).toBe(12 * 9);
  });
});

describe("collectTriangleSteps", () => {
  it("measures every mesh in the pose the model had when it began", () => {
    // Two meshes, so there is a slice between them, in a model that rolls
    // half way round between the slices, as one flying would
    const model = new Group().add(
      new Mesh(new BoxGeometry(1, 1, 1)),
      new Mesh(new BoxGeometry(1, 1, 1).translate(0, 0, 4)),
    );
    const flying = new Group().add(model);

    const still = collectTriangles(model);
    const steps = collectTriangleSteps(model);

    steps.next();
    flying.rotation.x = Math.PI / 2;
    flying.updateMatrixWorld(true);

    let next = steps.next();

    while (next.done !== true) next = steps.next();

    expect(Array.from(next.value)).toEqual(Array.from(still));
  });
});
