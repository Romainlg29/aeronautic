import { useEffect, useLayoutEffect, useMemo } from "react";
import {
  type AnimationAction,
  LoopOnce,
  type Mesh,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { basePath } from "@/lib/shared";
import { useClips, useModel } from "./model";

const MODEL = `${basePath}/fighter.glb`;

type Nodes = ReturnType<typeof useModel>["nodes"];

/**
 * The docs' fighter, on its wheels. Its afterburner cones and pylons are
 * flagged hidden in their extras, which three hands over as `userData`.
 */
export const useFighter = () => {
  const gltf = useModel(MODEL);

  useLayoutEffect(() => {
    gltf.scene.traverse((node) => {
      if (node.userData.visible_default === false) node.visible = false;
    });
  }, [gltf.scene]);

  return gltf;
};

/** Plays a clip once, and holds its end. */
export const playOnce = (action: AnimationAction) => {
  action.setLoop(LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
};

/** The fighter in the air: it folds its gear away once it is on screen. */
export const useFlyingFighter = () => {
  const gltf = useFighter();
  const actions = useClips(gltf.animations, gltf.scene);

  useEffect(() => {
    const retract = actions.get("ANIM_Gear_Retract");

    if (retract) playOnce(retract);
  }, [actions]);

  return gltf;
};

/** Its two nozzle exits, for what starts at them. */
export const useEngines = (nodes: Nodes) =>
  useMemo(
    () => ({ engines: [nodes.FX_Exhaust_L, nodes.FX_Exhaust_R] as Object3D[] }),
    [nodes],
  );

/**
 * Its lights, on the anchors the model gives each. The landing and taxi
 * lights are on the nose gear's leg, and point along their anchors' -Z.
 */
export const useLamps = (nodes: Nodes) =>
  useMemo(() => {
    const anchor = (name: string) => nodes[`LIGHT_${name}_Anchor`] as Object3D;

    return {
      navigation: [
        { side: "left", at: anchor("Nav_L") },
        { side: "right", at: anchor("Nav_R") },
        { side: "aft", at: anchor("Nav_Tail_C") },
      ],
      anticollision: [
        { at: anchor("Strobe_Top_C"), color: "white" },
        { at: anchor("Strobe_Bottom_C"), color: "red", phaseSeconds: 0.5 },
      ],
      beams: [
        { at: anchor("Landing_C"), lamp: "landing", onGear: true },
        { at: anchor("Taxi_C"), lamp: "taxi", onGear: true },
      ],
    } as const;
  }, [nodes]);

/** The gear and its doors, and the pylons: not the shape the air flies round. */
const NOT_AIRFRAME =
  /^(GEAR_|DOOR_|HINGE_Gear|CTRL_Gear|HINGE_Door|CTRL_Door|PYLON_|BAY_)/;

/** Whether a mesh of the fighter is part of its airframe, to be measured. */
export const airframeOnly = (mesh: Mesh): boolean => {
  for (let node: Object3D | null = mesh; node; node = node.parent) {
    if (!node.visible || NOT_AIRFRAME.test(node.name)) return false;
  }

  return true;
};

/** The lenses of the lights `<Lights>` draws. */
const LENS = /^Light_(Nav_Red|Nav_Green|White)$/;

/**
 * Takes the model's own glow off the lenses of the lights `<Lights>` draws,
 * while it draws them: the glare is already each light's from its candelas,
 * and a lens a pixel wide would blink through the bloom as the camera turns.
 */
export const useLensesUnlit = (scene: Object3D) => {
  useLayoutEffect(() => {
    const kept = new Map<MeshStandardMaterial, number>();

    scene.traverse((node) => {
      const material = (node as Partial<Mesh>).material as
        | MeshStandardMaterial
        | undefined;

      if (material && LENS.test(material.name)) {
        kept.set(material, material.emissiveIntensity);
      }
    });

    for (const material of kept.keys()) material.emissiveIntensity = 0;

    return () => {
      for (const [material, intensity] of kept) {
        material.emissiveIntensity = intensity;
      }
    };
  }, [scene]);
};
