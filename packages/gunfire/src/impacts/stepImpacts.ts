import { filmRate } from "../filmRate";
import type { Renderer } from "../step";
import type { Pool } from "../shots";
import type { BulletImpacts } from "./BulletImpacts";
import type { Fleck } from "./flecks";

/** @hot */
const dropSpent = (flecks: Pool<Fleck>, nowSeconds: number) => {
  for (let index = flecks.count - 1; index >= 0; index--) {
    const fleck = flecks.items[index];

    if (nowSeconds - fleck.bornSeconds >= fleck.lifeSeconds) {
      flecks.release(index);
    }
  }
};

/**
 * The impacts' clock, once a frame however many cameras and meshes draw them.
 * @param impacts Whose it is
 * @param renderer The renderer
 * @hot
 * @internal
 */
export const stepImpacts = (impacts: BulletImpacts, renderer: Renderer) => {
  if (renderer.info.frame === impacts._frameNumber) return;

  impacts._frameNumber = renderer.info.frame;
  impacts._timer.step(impacts.timeScale);
  impacts._filmRate = filmRate(impacts.timeScale, impacts._filmRate);
  impacts._origin.setFromMatrixPosition(impacts.group.matrixWorld);

  const { timeSeconds } = impacts._timer;

  dropSpent(impacts._flashes, timeSeconds);
  dropSpent(impacts._sparks, timeSeconds);
  dropSpent(impacts._jets, timeSeconds);
  impacts._report();
};
