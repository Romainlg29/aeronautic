import { useInstance } from "@aeronautic/core/react";
import { useEarth, useEarthFrame } from "@earthkit/globe/react";
import { useThree } from "@react-three/fiber";
import { LRUCache, PriorityQueue } from "3d-tiles-renderer/core";
import { TilesRenderer } from "3d-tiles-renderer/three";
import { GLTFExtensionsPlugin } from "3d-tiles-renderer/three/plugins";
import { type FC, useLayoutEffect } from "react";
import type {
  Mesh,
  MeshStandardMaterial,
  Object3D,
  WebGLRenderer,
} from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";

/** How far a tile may be from the real thing on screen before a finer one. */
const ERROR_TARGET_PIXELS = 12;

/** What the city may keep on the GPU, and what it is trimmed back to. */
const MOST_BYTES = 300 * 2 ** 20;
const LEAST_BYTES = 0.75 * MOST_BYTES;

/** A cache of its own: the default is one with the ground's, which it fills. */
const createCache = ({ unloadPriorityCallback }: LRUCache) => {
  const cache = new LRUCache();

  cache.maxBytesSize = MOST_BYTES;
  cache.minBytesSize = LEAST_BYTES;
  cache.unloadPriorityCallback = unloadPriorityCallback;

  return cache;
};

/** A queue of its own too, for the ground not to wait behind the city. */
const createQueue = ({ maxJobs, priorityCallback }: PriorityQueue) => {
  const queue = new PriorityQueue();

  queue.maxJobs = maxJobs;
  queue.priorityCallback = priorityCallback;

  return queue;
};

/** Walls and roofs in their photographs' colours: no metal, no gloss. */
const paintMatte = (model: Object3D) => {
  model.traverse((node) => {
    const material = (node as Partial<Mesh>).material as
      | MeshStandardMaterial
      | undefined;

    if (!material) return;

    material.metalness = 0;
    material.roughness = 1;
  });
};

const createTiles = (url: string) => {
  const tiles = new TilesRenderer(url);

  tiles.lruCache = createCache(tiles.lruCache);
  tiles.parseQueue = createQueue(tiles.parseQueue);
  tiles.processNodeQueue = createQueue(tiles.processNodeQueue);
  tiles.errorTarget = ERROR_TARGET_PIXELS;
  tiles.registerPlugin(
    new GLTFExtensionsPlugin({ dracoLoader: new DRACOLoader() }),
  );
  tiles.addEventListener("load-model", ({ scene }) => paintMatte(scene));

  return tiles;
};

/**
 * A city in 3D Tiles on earthkit's globe, lit by its sun and seen through its
 * air. Its next release has a `<Tileset>` that does this and more.
 */
export const CityTiles: FC<{ url: string }> = ({ url }) => {
  const earth = useEarth();
  const renderer = useThree((state) => state.renderer);
  const camera = useThree((state) => state.camera);
  const tiles = useInstance(() => createTiles(url), [url]);

  useLayoutEffect(() => {
    earth.add(tiles.group);
    tiles.setCamera(camera);

    return () => {
      tiles.deleteCamera(camera);
      earth.remove(tiles.group);
    };
  }, [earth, tiles, camera]);

  useEarthFrame(() => {
    // Typed for the older renderer, and reads only its size
    tiles.setResolutionFromRenderer(
      camera,
      renderer as unknown as WebGLRenderer,
    );
    tiles.update();
  });

  return null;
};
