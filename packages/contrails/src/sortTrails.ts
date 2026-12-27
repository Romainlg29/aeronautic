import { SeenMiddle } from "@aeronautic/core";
import type { Camera } from "three";
import type { Contrails } from "./Contrails";
import { scratchVector } from "./contrailsScratch";

const middle = new SeenMiddle();

/** Enough of the puffs to tell where the trails are */
const LOOKED_AT = 64;

/**
 * Sort the trails from the middle of what the camera sees of them, so they
 * fall among the other effects as they stand.
 * @param contrails Whose they are
 * @param camera The camera
 * @hot
 * @internal
 */
export const sortTrails = (contrails: Contrails, camera: Camera) => {
  const { mesh, _laid: laid } = contrails;
  const drawn = mesh.geometry.drawRange.count / 6 / laid.centres.length;
  const step = Math.max(Math.floor(drawn / LOOKED_AT), 1);

  middle.begin();

  for (const centres of laid.centres) {
    for (let puff = 0; puff < drawn; puff += step) {
      scratchVector
        .fromArray(centres, puff * 3)
        .applyMatrix4(mesh.matrixWorld)
        .applyMatrix4(camera.matrixWorldInverse);

      // What is behind the camera hides nothing
      if (scratchVector.z > 0) continue;

      middle.add(scratchVector.x, scratchVector.y, scratchVector.z, 1);
    }
  }

  middle.sort(mesh, camera.matrixWorld);
};
