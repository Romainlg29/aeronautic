import type { VolumePass } from "@aeronautic/core";
import { useInstance, Volumes } from "@aeronautic/core/react";
import { useThree } from "@react-three/fiber";
import { type FC, type ReactNode, useEffect } from "react";
import { AgXToneMapping } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { PMREMGenerator } from "three/webgpu";

const withBloom = ({ output }: VolumePass) =>
  output.add(bloom(output, 0.3, 0.2, 1));

/**
 * Draws the frame through bloom, then AgX, with the effects inside it, which
 * are marched per pixel, at half the resolution. It takes over rendering.
 */
export const Grade: FC<{ children?: ReactNode }> = ({ children }) => {
  const renderer = useThree((state) => state.renderer);

  useEffect(() => {
    renderer.toneMapping = AgXToneMapping;
  }, [renderer]);

  return <Volumes initialOutputNode={withBloom}>{children}</Volumes>;
};

/**
 * Gives metal something to reflect: a lit room, as strongly as the sky says.
 * Built once, since taking the map away recompiles every material it is on.
 */
export const Reflections: FC = () => {
  const { renderer, scene } = useThree();
  const room = useInstance(() => new RoomEnvironment(), []);

  useEffect(() => {
    const generator = new PMREMGenerator(renderer);
    const target = generator.fromScene(room, 0.04);

    scene.environment = target.texture;

    return () => {
      scene.environment = null;
      target.dispose();
      generator.dispose();
    };
  }, [renderer, scene, room]);

  return null;
};
