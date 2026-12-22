import {
  AgXToneMapping,
  Color,
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene,
} from "three";
import { RenderPipeline, WebGPURenderer } from "three/webgpu";
import { SceneClock } from "./clock";
import { SCENES } from "./index";
import type { BuiltScene, SceneContext } from "./types";

const WIDTH_PIXELS = 640;
const HEIGHT_PIXELS = 360;
const STEP_SECONDS = 1 / 30;

/** Frames at full size before the picture: the tiers follow the size. */
const FINAL_FRAMES = 3;

const makeContext = async (root: HTMLElement): Promise<SceneContext> => {
  const renderer = new WebGPURenderer({
    antialias: false,
    forceWebGL: new URLSearchParams(location.search).has("webgl"),
  });

  await renderer.init();
  renderer.toneMapping = AgXToneMapping;
  root.className = "scene";
  root.append(renderer.domElement);

  const scene = new Scene();
  const sun = new DirectionalLight(0xffffff, 2);

  sun.position.set(5, 10, 5);
  // With none the canvas is transparent, and a flame has little alpha
  scene.background = new Color(0x05070c);
  scene.add(sun, new HemisphereLight(0xbfd4ff, 0x30343a, 0.8));

  const camera = new PerspectiveCamera(
    40,
    WIDTH_PIXELS / HEIGHT_PIXELS,
    0.1,
    20_000,
  );

  return { scene, camera, renderer };
};

/** What draws one frame of a scene: the renderer, or the scene's own pass. */
const makeRender = (
  { scene, camera, renderer }: SceneContext,
  { outputNode }: BuiltScene,
) => {
  if (!outputNode) return () => renderer.render(scene, camera);

  const pipeline = new RenderPipeline(renderer, outputNode);

  return () => pipeline.render();
};

/**
 * Runs a scene to its picture, a step at a time, then says so on the page's
 * `data-scene` for the picture checks.
 * @param name Which of `SCENES`
 * @param root Where the canvas goes
 */
export const drawScene = async (name: string, root: HTMLElement) => {
  const build = SCENES.get(name);

  if (!build) {
    throw new Error(`No scene "${name}": ${[...SCENES.keys()].join(", ")}`);
  }

  const context = await makeContext(root);
  const clock = new SceneClock();
  const built = await build(context);
  const render = makeRender(context, built);
  const frames = Math.round(built.seconds / STEP_SECONDS);

  let frame = 0;

  // Small until the end: what matters before it is time passing
  context.renderer.setSize(32, 18);

  // The renderer's own loop: a node updates once per turn of it
  await new Promise<void>((resolve) => {
    void context.renderer.setAnimationLoop(() => {
      if (frame === frames) {
        context.renderer.setSize(WIDTH_PIXELS, HEIGHT_PIXELS);
      }

      if (frame++ === frames + FINAL_FRAMES) {
        void context.renderer.setAnimationLoop(null);
        resolve();

        return;
      }

      clock.step(STEP_SECONDS);
      built.update?.(STEP_SECONDS);
      render();
    });
  });

  document.documentElement.dataset.scene = "drawn";
};
