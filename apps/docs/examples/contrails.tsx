import type { ContrailLook } from "@aeronautic/contrails";
import { type FC, useRef } from "react";
import { ContrailsControls, START_SETTINGS } from "./parts/contrails-controls";
import { ContrailsFighter } from "./parts/contrails-fighter";
import { Note, useSettings } from "./shared/controls";
import { Stage } from "./shared/stage";

/** The same sun as the stage's own light. */
const SUN_LOOK: Partial<ContrailLook> = { sunDirection: [-5, 10, 5] };

/** Contrails on the docs' fighter at cruise. */
const ContrailsExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const line = useRef<HTMLSpanElement>(null);

  return (
    <Stage
      camera={[44, 6, -76]}
      target={[0, -2, 34]}
      fov={16}
      floor={null}
      reflections
      daylight
      overlay={
        <>
          <ContrailsControls settings={settings} change={change} />
          <Note line={line} />
        </>
      }
    >
      <ContrailsFighter settings={settings} look={SUN_LOOK} line={line} />
    </Stage>
  );
};

export default ContrailsExample;
