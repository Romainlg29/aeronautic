import {
  Afterburner,
  type AfterburnerHandle,
} from "@aeronautic/afterburner/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useRef } from "react";
import type { Vector3Tuple } from "three";
import { Nozzle } from "./shared/nozzle";
import { Stage } from "./shared/stage";

/** Written in place, so a frame allocates nothing. */
const aim: Vector3Tuple = [0, 0, 1];

/** Spools up and down, writing the throttle through a ref. */
const Spool: FC<{ engine: RefObject<AfterburnerHandle | null> }> = ({
  engine,
}) => {
  useFrame(({ elapsed }) => {
    if (!engine.current) return;

    // From most of military power through the burner's light-off to full
    // reheat and back, every few seconds: in reheat about two fifths of it
    engine.current.throttle = 0.95 + 0.15 * Math.sin(elapsed * 0.9);

    // A wobble of the nozzle's aim, as a vectoring nozzle would
    aim[1] = 0.08 * Math.sin(elapsed * 0.6);
    engine.current.setDirection(aim);
  });

  return null;
};

/** Throttle and aim changed every frame without a React render. */
const ThrottleRef: FC = () => {
  const engine = useRef<AfterburnerHandle>(null);

  return (
    <Stage>
      <Spool engine={engine} />
      <Nozzle />
      <Afterburner ref={engine} preset="afterburner" />
    </Stage>
  );
};

export default ThrottleRef;
