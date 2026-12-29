import { useInstance } from "@aeronautic/core/react";
import type { PilotInput } from "@aeronautic/flight-model";
import type { FlightModelHandle } from "@aeronautic/flight-model/react";
import { useEarth } from "@earthkit/globe/react";
import {
  type RefObject,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { type Group, Object3D } from "three";
import { TrailingFrame } from "../shared/trailing-frame";
import { GroundWatch } from "./ground-watch";
import { LowPass } from "./low-pass";
import { SeaUnder } from "./sea-under";
import { CENTER } from "./yokohama";
import { YOKOHAMA_STARTS, type YokohamaStart } from "./yokohama-starts";

export type HarborFlight = {
  /** What the pilot does, read each step */
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;

  /** Where it starts. Another one puts it there */
  start: YokohamaStart;
};

/**
 * What flying round the harbour takes besides the aircraft: starting it again
 * when it hits something, the low pass that flies itself, and the sea under it.
 */
export const useHarborFlight = (
  { pilot, model, start }: HarborFlight,
  place: RefObject<Group | null>,
) => {
  const earth = useEarth();
  const body = useInstance(() => new Object3D(), []);
  const trailing = useInstance(() => new TrailingFrame(), []);
  const ground = useInstance(() => new GroundWatch(earth, CENTER), [earth]);
  const sea = useInstance(() => new SeaUnder(), []);
  const lowPass = useInstance(() => new LowPass(), []);
  const controls = useRef<Partial<PilotInput>>(pilot.current);
  const [isOverSea, setOverSea] = useState(false);

  const restart = useCallback(() => {
    lowPass.engage(start === "bay");
    trailing.restart();
    model.current?.place(YOKOHAMA_STARTS[start].place);
  }, [start, lowPass, trailing, model]);

  useLayoutEffect(restart, [restart]);

  /** Once a frame, after the aircraft has flown: whether there is one yet. */
  const follow = (deltaSeconds: number) => {
    if (!place.current?.parent || !model.current) return false;

    model.current.pose(body);

    if (
      ground.isLost(deltaSeconds, body.position, sea.heightOf(body.position))
    ) {
      restart();
      model.current.pose(body);
    }

    // Only as it crosses the shore: the same again renders nothing
    setOverSea(ground.isOverSea);
    sea.follow(body.position, place.current.parent);
    controls.current = lowPass.fly(
      pilot.current,
      body,
      sea.heightOf(body.position),
      deltaSeconds,
    );
    trailing.follow(deltaSeconds, body, place.current);

    return true;
  };

  return { sea, isOverSea, input: () => controls.current, follow };
};

/** How high it is over the sea, for a readout: 0 until there is one. */
export const useHeightOverSea = (
  model: RefObject<FlightModelHandle | null>,
) => {
  const body = useInstance(() => new Object3D(), []);
  const sea = useInstance(() => new SeaUnder(), []);

  return () => {
    model.current?.pose(body);

    return sea.heightOf(body.position);
  };
};
