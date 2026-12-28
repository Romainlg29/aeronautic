import type { BufferGeometry, DataArrayTexture } from "three";
import { puffLayers } from "./puffGeometry";

/**
 * Draw one trail's worth of puffs, and send only the layers they are in. With
 * none an empty one is drawn, as WebGPU warns of a draw of nothing.
 * @param texture The puffs, just written
 * @param geometry What draws them
 * @param laid How many there are
 * @param hadLaid Whether there were any the last time
 * @hot
 * @internal
 */
export const sendPuffs = (
  texture: DataArrayTexture,
  geometry: BufferGeometry,
  laid: number,
  hadLaid: boolean,
) => {
  if (laid === 0) (texture.image.data as Float32Array).fill(0, 0, 4);

  geometry.setDrawRange(0, Math.max(laid, 1) * 6);

  if (laid === 0 && !hadLaid) return;

  for (let layer = 0; layer < puffLayers(laid); layer++) {
    texture.addLayerUpdate(layer);
  }

  texture.needsUpdate = true;
};
