import { useStableValue, type EffectScene } from "@aeronautic/core/react";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type Ref,
  type RefObject,
} from "react";
import type { Group, Object3D } from "three";

type Drawn<Quality> = {
  group: Group;
  mesh: Object3D;
  setQuality: (quality: Quality) => void;
};

/**
 * Hang an effect on its component's group, draw it in the pass if there is
 * one, and keep its quality and its ref.
 * @param effect The effect's class
 * @param props The component's, and where it is drawn
 * @returns The ref of the component's group
 * @internal
 */
export const usePuffEffect = <Quality, Effect extends Drawn<Quality>>(
  effect: Effect,
  props: {
    pass: EffectScene["pass"];
    quality: Quality;
    ref: Ref<Effect> | undefined;
    target?: Object3D | null;
  },
): RefObject<Group | null> => {
  const { pass, ref, target } = props;
  const group = useRef<Group>(null);
  const quality = useStableValue(props.quality);

  // The lights stay in the group, lighting the scene
  useLayoutEffect(() => {
    if (!pass) return;

    pass.scene.add(effect.mesh);

    return () => void pass.scene.remove(effect.mesh);
  }, [pass, effect]);

  // A new target is a new group: hang the effect on it
  useLayoutEffect(() => {
    group.current?.add(effect.group);

    return () => void effect.group.removeFromParent();
  }, [effect, target]);

  useLayoutEffect(() => effect.setQuality(quality), [effect, quality]);
  useImperativeHandle(ref, () => effect, [effect]);

  return group;
};
