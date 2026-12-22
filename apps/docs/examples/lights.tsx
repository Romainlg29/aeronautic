import { exposureEv100 } from "@aeronautic/lights/physics";
import { Lights, type LightsHandle } from "@aeronautic/lights/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useEffect, useMemo, useRef } from "react";
import type { AnimationAction } from "three";
import { Apron } from "./parts/apron";
import {
  LightsControls,
  type LightsSettings,
  START_SETTINGS,
} from "./parts/lights-controls";
import { Note, useSettings } from "./shared/controls";
import {
  playOnce,
  useFighter,
  useLamps,
  useLensesUnlit,
} from "./shared/fighter";
import { useClips } from "./shared/model";
import { useReadout, written } from "./shared/readout";
import { Stage } from "./shared/stage";

/** How far down the gear is, from how far its retraction has played. */
const gearDown = (retract?: AnimationAction) =>
  retract ? 1 - retract.time / retract.getClip().duration : 1;

/** Plays the retraction for up, and plays it back for down. */
const useGear = (
  retract: AnimationAction | undefined,
  gear: LightsSettings["gear"],
) =>
  useEffect(() => {
    if (!retract) return;

    retract.paused = false;
    retract.timeScale = gear === "up" ? 1 : -1;

    if (gear === "up" && retract.time === 0) retract.reset();

    playOnce(retract);
  }, [retract, gear]);

/** What the gear and the mist do to the lights, in words. */
const describe = (lights: LightsHandle, gear: number) => {
  const { aerosol, rayleigh } = lights.extinction;
  const kept = (channel: 0 | 2) =>
    written.percent(Math.exp(-(aerosol[channel] + rayleigh[channel]) * 1000));
  const heldOff = gear < 0.999 ? ", landing and taxi lights held off" : "";

  return (
    `gear ${written.percent(gear)} down${heldOff} · a light 1 km off keeps ` +
    `${kept(0)} of its red, ${kept(2)} of its blue`
  );
};

/** The fighter on its wheels, its lights on its own nodes. */
const LitFighter: FC<{
  settings: LightsSettings;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ settings, line }) => {
  const { scene, nodes, animations } = useFighter();
  const lamps = useLamps(nodes);
  const lights = useRef<LightsHandle>(null);
  const retract = useClips(animations, scene).get("ANIM_Gear_Retract");
  const exposure = exposureEv100(settings.ev100);
  const look = useMemo(() => ({ exposure }), [exposure]);

  useLensesUnlit(scene);
  useGear(retract, settings.gear);
  useFrame(() => lights.current?.setGear(gearDown(retract)));
  useReadout(line, () =>
    lights.current ? describe(lights.current, gearDown(retract)) : undefined,
  );

  return (
    <>
      <primitive object={scene} />
      <Lights
        ref={lights}
        // At full resolution: a lamp far off is a pixel or two
        pass={null}
        airframe={lamps}
        switches={settings.switches}
        air={{ visibilityMeters: settings.visibilityMeters }}
        look={look}
      />
      <Apron model={scene} exposure={exposure} />
    </>
  );
};

/** The docs' fighter on the apron at night, every light on. */
const LightsExample: FC = () => {
  const [settings, change] = useSettings(START_SETTINGS);
  const line = useRef<HTMLSpanElement>(null);

  return (
    <Stage
      camera={[-26, 12, -20]}
      target={[0, -2, 0]}
      floor={null}
      sky={false}
      overlay={
        <>
          <LightsControls settings={settings} change={change} />
          <Note line={line} />
        </>
      }
    >
      <LitFighter settings={settings} line={line} />
    </Stage>
  );
};

export default LightsExample;
