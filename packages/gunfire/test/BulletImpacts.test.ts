import { Group, PerspectiveCamera, Vector3, type Vector2 } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Gunfire } from "../src/Gunfire";
import type { LineMesh } from "../src/gunMeshes";
import { BulletImpacts } from "../src/impacts/BulletImpacts";

const camera = new PerspectiveCamera(50, 1, 0.1, 10_000);

camera.position.set(0, 0, 50);
camera.updateMatrixWorld();

let nowMilliseconds = 0;
let frame = 0;

/** Draw meshes once, a while after the last frame. */
const render = (meshes: readonly LineMesh[], deltaSeconds: number) => {
  nowMilliseconds += deltaSeconds * 1000;
  vi.spyOn(performance, "now").mockReturnValue(nowMilliseconds);
  frame++;

  for (const mesh of meshes) {
    mesh.onBeforeRender(
      {
        info: { frame },
        getDrawingBufferSize: (target: Vector2) => target.set(800, 800),
      } as never,
      { fog: null } as never,
      camera,
      null as never,
      null as never,
      null as never,
    );
  }
};

const draw = (impacts: BulletImpacts, deltaSeconds: number) => {
  impacts.group.updateMatrixWorld();
  render([impacts.dust, impacts.light], deltaSeconds);
};

/** The far ends of a mesh's lines, in the world. */
const endsOf = (mesh: LineMesh) =>
  Array.from({ length: mesh.geometry.instanceCount }, (_line, index) =>
    new Vector3()
      .fromBufferAttribute(
        mesh.geometry.getAttribute("lineEnd") as never,
        index,
      )
      .applyMatrix4(camera.matrixWorld),
  );

const middleOf = (mesh: LineMesh) => {
  const ends = endsOf(mesh);

  return ends
    .reduce((sum, end) => sum.add(end), new Vector3())
    .divideScalar(ends.length);
};

/** Impacts whose clock has started. */
const started = (...options: ConstructorParameters<typeof BulletImpacts>) => {
  const impacts = new BulletImpacts(...options);

  draw(impacts, 0);

  return impacts;
};

afterEach(() => vi.restoreAllMocks());

describe("a hit", () => {
  it("throws sparks from metal only, and leaves nothing in the end", () => {
    for (const [surface, sparks] of [
      ["metal", true],
      ["soil", false],
      ["water", false],
    ] as const) {
      const impacts = started();
      const heard = vi.fn();

      impacts.subscribe(heard);
      impacts.hit({ surface });
      expect(impacts.state.active).toBe(true);
      draw(impacts, 0.02);
      expect(impacts.light.geometry.instanceCount > 1).toBe(sparks);

      draw(impacts, 10);
      expect(impacts.state.active).toBe(false);
      expect(heard).toHaveBeenCalledTimes(2);
    }
  });

  it("throws water about as high as it is told, and lets it fall", () => {
    const impacts = started({ splashHeightMeters: 10 });

    impacts.hit({ surface: "water" });

    let highest = 0;
    let last = 0;

    for (let time = 0; time < 2.4; time += 0.05) {
      draw(impacts, 0.05);
      last = Math.max(...endsOf(impacts.dust).map((end) => end.y));
      highest = Math.max(highest, last);
    }

    expect(highest).toBeGreaterThan(6);
    expect(highest).toBeLessThanOrEqual(10);
    expect(last).toBeLessThan(highest / 2);
  });

  it("keeps dust over the ground, and no higher than it is told", () => {
    const impacts = started({ dustHeightMeters: 4 });

    impacts.hit({ surface: "soil" });

    for (let time = 0; time < 2; time += 0.1) {
      draw(impacts, 0.1);

      for (const { y } of endsOf(impacts.dust)) {
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(4.5);
      }
    }
  });
});

describe("how it is drawn", () => {
  it("shows more of the sun with the sun behind the eye", () => {
    const [behind, ahead] = [1, -1].map((side) => {
      const impacts = started({ sunDirection: [0, 0, side] });

      impacts.hit({ surface: "soil" });
      draw(impacts, 0.1);

      return impacts.dust.geometry.getAttribute("lineLight").getX(0);
    });

    expect(behind).toBeGreaterThan(ahead * 1.3);
  });

  it("is the same whatever the frames", () => {
    const heights = [1, 30].map((frames) => {
      const random = vi.spyOn(Math, "random").mockReturnValue(0.3);
      const impacts = started();

      impacts.hit({ surface: "metal" });
      random.mockRestore();
      for (let index = 0; index < frames; index++) draw(impacts, 0.1 / frames);

      return middleOf(impacts.light);
    });

    expect(heights[0].distanceTo(heights[1])).toBeLessThan(1e-3);
  });
});

describe("where it is", () => {
  it("is read in the frame of what was hit", () => {
    const jet = new Group();

    jet.position.set(100, 20, -30);
    jet.rotation.y = Math.PI / 2;

    const impacts = started();

    impacts.hit({ surface: "metal", object: jet, position: [0, 0, -5] });
    draw(impacts, 1e-4);
    expect(
      middleOf(impacts.light).distanceTo(new Vector3(95, 20, -30)),
    ).toBeLessThan(0.1);
  });

  it("sends the sparks the way the round glances off", () => {
    const impacts = started({ sparkSeconds: 1 });

    for (let hit = 0; hit < 10; hit++) {
      impacts.hit({ surface: "metal", direction: [1, -1, 0] });
    }
    draw(impacts, 0.1);

    const { x, y } = middleOf(impacts.light);

    expect(x).toBeGreaterThan(0.5);
    expect(y).toBeGreaterThan(0.5);
  });

  it("takes the normal's side the round came from", () => {
    const impacts = started();

    impacts.hit({
      surface: "metal",
      normal: [0, -1, 0],
      direction: [0, -1, 0],
    });
    draw(impacts, 0.05);
    expect(middleOf(impacts.light).y).toBeGreaterThan(0);
  });

  it("carries the sparks on with what was hit, and the wind with the dust", () => {
    const impacts = started({ windMetersPerSecond: [0, 0, 10] });

    impacts.hit({ surface: "metal", velocityMetersPerSecond: [200, 0, 0] });
    draw(impacts, 0.04);
    expect(middleOf(impacts.light).x).toBeGreaterThan(5);

    impacts.clear();
    impacts.hit({ surface: "soil" });
    draw(impacts, 1.5);
    expect(middleOf(impacts.dust).z).toBeGreaterThan(10);
  });
});

describe("the quality", () => {
  it("caps what is in the air, the oldest going first", () => {
    const impacts = started({ quality: { sparks: 20, jets: 10 } });

    for (let hit = 0; hit < 30; hit++) {
      impacts.hit({ surface: "metal" });
      impacts.hit({ surface: "water" });
    }
    draw(impacts, 0.01);
    expect(impacts.dust.geometry.instanceCount).toBe(10);
    // As many flashes as sparks, at most
    expect(impacts.light.geometry.instanceCount).toBe(40);

    impacts.setQuality({ sparks: 5, jets: 3 });
    draw(impacts, 0.01);
    expect(impacts.dust.geometry.instanceCount).toBe(3);
    expect(impacts.light.geometry.instanceCount).toBe(10);
  });
});

describe("a long burst", () => {
  it("thins the oldest dust out before it is dropped for new", () => {
    const impacts = started({ quality: { jets: 100, jetsPerHit: 10 } });
    const amountOf = (index: number) =>
      impacts.dust.geometry.getAttribute("lineLight").getW(index);

    for (let hit = 0; hit < 10; hit++) impacts.hit({ surface: "soil" });
    draw(impacts, 0.01);
    expect(amountOf(0)).toBeLessThan(amountOf(99) * 0.05);
    expect(amountOf(50)).toBeCloseTo(amountOf(99), 1);
  });
});

describe("stopRound", () => {
  it("is given a round's whole way, and ends the one that hit", () => {
    const wall = -120;
    const ways: { from: number; to: number }[] = [];
    const gunfire = new Gunfire({
      muzzles: [{ at: [0, 0, -3] }],
      airspeedMetersPerSecond: 0,
      dispersionRadians: 0,
      tracerEvery: 1,
      stopRound: (from, to) => {
        ways.push({ from: from.z, to: to.z });

        return from.z >= wall && to.z < wall;
      },
    });
    const fly = (deltaSeconds: number) => {
      gunfire.group.updateMatrixWorld();
      render([gunfire.smoke, gunfire.light], deltaSeconds);
    };

    fly(0);
    gunfire.burst(1);
    for (let index = 0; index < 30; index++) fly(1 / 60);

    expect(gunfire.state.tracers).toBe(0);
    expect(ways[0].from).toBeCloseTo(-3);
    expect(ways.at(-1)!.to).toBeLessThan(wall);

    // End to end: nothing thin enough is missed between two frames
    for (let index = 1; index < ways.length; index++) {
      expect(ways[index].from).toBeCloseTo(ways[index - 1].to);
    }
  });
});
