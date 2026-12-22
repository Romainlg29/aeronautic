import {
  AFTERBURNER_MAX_THROTTLE,
  AFTERBURNER_PRESETS,
  type AfterburnerPresetName,
  resolveAfterburnerParams,
  resolveAfterburnerProfile,
} from "@aeronautic/afterburner";
import { jetState } from "@aeronautic/afterburner/physics";
import { Afterburner } from "@aeronautic/afterburner/react";
import { type FC, useState } from "react";
import { Choice, Controls } from "./shared/controls";
import { Nozzle } from "./shared/nozzle";
import { Aim } from "./shared/orbit";
import { Stage } from "./shared/stage";

const NAMES = Object.keys(AFTERBURNER_PRESETS) as AfterburnerPresetName[];
const TABLE = Object.fromEntries(
  NAMES.map((name) => [name, { label: name }]),
) as Record<AfterburnerPresetName, { label: string }>;

/** Every built-in preset on one nozzle, its own size. */
const PresetsGallery: FC = () => {
  const [name, setName] = useState<AfterburnerPresetName>("rocket-methalox");
  const params = resolveAfterburnerParams(undefined, name);
  const radius = params.nozzleRadiusMeters;

  // Far enough back for the whole plume at full power, as long as the physics
  // makes it, and the can
  const { reachMeters } = jetState(
    params,
    AFTERBURNER_MAX_THROTTLE,
    resolveAfterburnerProfile(undefined, name),
  );
  const reach = reachMeters + radius * 4;

  return (
    <Stage
      overlay={
        <Controls>
          <Choice
            label="preset"
            table={TABLE}
            value={name}
            onChange={setName}
          />
        </Controls>
      }
    >
      <Aim
        camera={[-reach * 0.95, reach * 0.15, reach * 0.4]}
        target={[0, 0, reach * 0.4]}
      />
      <Nozzle radiusMeters={radius} />
      <Afterburner preset={name} />
    </Stage>
  );
};

export default PresetsGallery;
