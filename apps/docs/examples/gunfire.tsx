import type { GunfireHandle } from "@aeronautic/gunfire/react";
import { type FC, useRef } from "react";
import {
  GunControls,
  START_SETTINGS,
  VIEWS,
  type GunSettings,
} from "./parts/gun-controls";
import { FiringFighter } from "./parts/firing-fighter";
import { useSettings } from "./shared/controls";
import { Aim } from "./shared/orbit";
import { Stage } from "./shared/stage";

/** The docs' fighter firing its gun at dusk. */
const GunfireExample: FC = () => {
  const [settings, change] = useSettings<GunSettings>(START_SETTINGS);
  const gunfire = useRef<GunfireHandle>(null);
  const { camera, target } = VIEWS[settings.view];

  return (
    <Stage
      camera={camera}
      target={target}
      fov={45}
      floor={null}
      sky={false}
      overlay={
        <GunControls
          settings={settings}
          change={change}
          hold={(held) =>
            held ? gunfire.current?.start() : gunfire.current?.stop()
          }
          burst={() => gunfire.current?.burst(50)}
        />
      }
    >
      <Aim camera={camera} target={target} />
      <FiringFighter gunfire={gunfire} settings={settings} />
    </Stage>
  );
};

export default GunfireExample;
