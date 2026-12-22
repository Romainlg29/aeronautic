import type {
  AfterburnerHooks,
  AfterburnerSettings,
} from "@aeronautic/afterburner";
import { Afterburner, AfterburnerBatch } from "@aeronautic/afterburner/react";
import { type FC, useState } from "react";
import { atan, cos, float } from "three/tsl";
import { NozzleCan, type Outline, superellipse } from "./parts/nozzle-can";
import { Controls, Range } from "./shared/controls";
import { Stage } from "./shared/stage";

const RADIUS_METERS = 0.4;
const SPACING_METERS = 2.4;

// Eight lobes, 15% deep: r(θ) = 1 + 0.15 cos 8θ, in nozzle radii
const LOBES = 8;
const LOBE_DEPTH = 0.15;

/** The lobed outline on the CPU, for its can. */
const lobed: Outline = (angle) => 1 + LOBE_DEPTH * Math.cos(LOBES * angle);

/** The same formula in nodes, for its plume. */
const LOBED: AfterburnerHooks = {
  outline: {
    radius: (direction) =>
      cos(atan(direction.y, direction.x).mul(LOBES))
        .mul(LOBE_DEPTH)
        .add(float(1)),
    // The furthest it ever reaches, which the plume's bounds are widened to
    reach: 1 + LOBE_DEPTH,
  },
};

type ExitProps = {
  /** Its place in the row, from the left */
  lane: number;
  outline: Outline;
  engine: AfterburnerSettings;
};

/** One engine: its can, and its plume through the same outline. */
const Exit: FC<ExitProps> = ({ lane, outline, engine }) => (
  <group position={[(1.5 - lane) * SPACING_METERS, 0, 0]}>
    <NozzleCan
      outline={outline}
      radiusMeters={RADIUS_METERS}
      rollRadians={engine.nozzleRoll ?? 0}
    />
    <Afterburner preset="afterburner" {...engine} />
  </group>
);

const round: Outline = () => 1;
const oval = superellipse(1.6, 2);
const flat = superellipse(3, 6);

/** Four exits on one engine, with the outline's roll and how long it lasts. */
const NozzleShapes: FC = () => {
  const [nozzleRoll, setRoll] = useState(0);
  const [nozzleOutlineLength, setLength] = useState(1);
  const shared = {
    nozzleRadiusMeters: RADIUS_METERS,
    nozzleRoll,
    nozzleOutlineLength,
  };
  const ovalEngine = { ...shared, nozzleAspect: 1.6 };
  const flatEngine = { ...shared, nozzleAspect: 3, nozzleSquareness: 6 };

  return (
    <Stage
      camera={[-7, 7, -9]}
      target={[0, 0, 4]}
      floor={-2}
      overlay={
        <Controls>
          <Range
            label="roll"
            reading={`${nozzleRoll.toFixed(2)} rad`}
            min={-Math.PI / 2}
            max={Math.PI / 2}
            value={nozzleRoll}
            onChange={setRoll}
          />
          <Range
            label="shape lasts"
            reading={`${nozzleOutlineLength.toFixed(2)} cores`}
            min={0}
            max={3}
            step={0.05}
            value={nozzleOutlineLength}
            onChange={setLength}
          />
        </Controls>
      }
    >
      <Exit lane={0} outline={round} engine={shared} />
      <Exit lane={1} outline={oval} engine={ovalEngine} />
      <Exit lane={2} outline={flat} engine={flatEngine} />

      {/* A hook is the batch's, so the lobed exit gets a batch of its own */}
      <AfterburnerBatch hooks={LOBED}>
        <Exit lane={3} outline={lobed} engine={shared} />
      </AfterburnerBatch>
    </Stage>
  );
};

export default NozzleShapes;
