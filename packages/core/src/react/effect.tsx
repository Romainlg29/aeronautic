import { createPortal, useThree, type ThreeElements } from "@react-three/fiber";
import { useLayoutEffect, type FC, type Ref } from "react";
import type { Group, Object3D } from "three";
import type { Flight } from "../Flight";
import { checkRenderer } from "../dev";
import { pickSettings } from "../settings";

import type { SceneBackdrop, VolumeTarget } from "../volumePass";
import { useProvidedFlight } from "./FlightProvider";
import { rendererOf } from "./rendererOf";
import { useStableValue } from "./stable";
import { useVolumePass } from "./volumes";

// What the effects' components share: the group they are, the flight they
// read and the scene they are drawn in

/** The props every effect on an aircraft takes, over a `<group>`'s. */
export type EffectProps = Omit<ThreeElements["group"], "ref"> & {
  /**
   * Sit on this object rather than where the component is in the tree: a
   * node of a loaded model, say. `position` is then in its frame
   */
  target?: Object3D | null;

  /** Which way the aircraft flies, in the group's frame. By default -Z */
  forward?: readonly [number, number, number];

  /** Which way is up for it. By default +Y */
  up?: readonly [number, number, number];

  /**
   * The flight to read, every frame without rendering: it wins over the props
   * it covers. By default the nearest `<FlightProvider>`'s; null reads only
   * the props
   */
  flight?: Flight | null;

  /**
   * Draw in passes of its own, from `createVolumePass` or
   * `createVolumeLayer`. By default the nearest
   * `<Volumes>`'s; null draws in the scene itself. Changing it rebuilds the
   * effect
   */
  pass?: VolumeTarget | null;
};

/** Where an effect is drawn. */
export type EffectScene = {
  /** The scene its volumes go in: the pass's, or the canvas's own */
  scene: Object3D;

  /** What they are drawn over, in a pass */
  backdrop: SceneBackdrop | undefined;

  /** The pass, if they are drawn in one */
  pass: VolumeTarget | null;
};

/**
 * Where an effect is drawn, warning when the renderer cannot draw it.
 * @param component The component, for the warning
 * @param given Its `pass` prop: undefined takes the nearest `<Volumes>`'s
 * @returns The scene, and the pass if there is one
 * @internal
 */
export const useEffectScene = (
  component: string,
  given?: VolumeTarget | null,
): EffectScene => {
  const scene = useThree((state) => state.scene);
  const renderer = useThree(rendererOf);
  const provided = useVolumePass();
  const pass = given === undefined ? provided : given;

  useLayoutEffect(
    () => checkRenderer(renderer, component),
    [renderer, component],
  );

  return { scene: pass?.scene ?? scene, backdrop: pass?.backdrop, pass };
};

/**
 * The flight an effect reads.
 * @param given Its `flight` prop: undefined takes the nearest provider's
 * @returns The flight, or null
 * @internal
 */
export const useEffectFlight = (
  given: Flight | null | undefined,
): Flight | null => {
  const provided = useProvidedFlight();

  return given === undefined ? provided : given;
};

/**
 * Give an instance its settings, whenever what is in them changes.
 * @param instance The effect's class
 * @param settings All of them: one left out goes back to its default
 * @internal
 */
export const useSettings = <Settings extends object>(
  instance: { setSettings: (settings: Settings) => void },
  settings: Settings,
) => {
  const stable = useStableValue(settings);

  useLayoutEffect(() => instance.setSettings(stable), [instance, stable]);
};

/**
 * Part a component's settings from its group's props.
 * @param defaults Every setting, as the class's defaults
 * @param props The component's props
 * @returns The settings, then the rest
 * @internal
 */
export const splitSettings = <Settings extends object, Props extends object>(
  defaults: Settings,
  props: Props,
): [Partial<Settings>, Omit<Props, keyof Settings>] => [
  pickSettings(defaults, props),
  Object.fromEntries(
    Object.entries(props).filter(([key]) => !(key in defaults)),
  ) as Omit<Props, keyof Settings>,
];

type FlownInstance = {
  flight: Flight | null;
  setFrame: (frame: {
    forward: [number, number, number];
    up: [number, number, number];
  }) => void;
};

/**
 * Fly an instance: which way is forward, and the flight it reads.
 * @param instance The effect's class
 * @param props The component's `forward` and `up`
 * @param flight The flight, from `useEffectFlight`
 * @internal
 */
export const useFlownInstance = (
  instance: FlownInstance,
  { forward, up }: Pick<EffectProps, "forward" | "up">,
  flight: Flight | null,
) => {
  const [forwardX, forwardY, forwardZ] = forward ?? [0, 0, -1];
  const [upX, upY, upZ] = up ?? [0, 1, 0];

  useLayoutEffect(() => {
    instance.setFrame({
      forward: [forwardX, forwardY, forwardZ],
      up: [upX, upY, upZ],
    });
  }, [instance, forwardX, forwardY, forwardZ, upX, upY, upZ]);

  useLayoutEffect(() => {
    instance.flight = flight;
  }, [instance, flight]);
};

/**
 * Props for a part of an effect: a `<group>`'s, and the node of a loaded model
 * it sits on.
 */
export type EffectPartProps = Omit<ThreeElements["group"], "ref"> & {
  /**
   * The object it sits on, in its frame, as an empty node of a glTF. Left out,
   * it sits where it is in the tree
   */
  target?: Object3D | null;
};

/** Props for `<EffectGroup>`: a `<group>`'s, and the object it sits on. */
export type EffectGroupProps = ThreeElements["group"] & {
  target: Object3D | null | undefined;
  ref: Ref<Group>;
};

/**
 * The group an effect is, where it is in the tree or on its `target`.
 * @param props The group's, and the target
 * @returns The group
 * @internal
 */
export const EffectGroup: FC<EffectGroupProps> = ({ target, ...group }) => {
  const node = <group {...group} />;

  // Into the target's own children, so it follows it as any child would
  return target ? createPortal(node, target) : node;
};
