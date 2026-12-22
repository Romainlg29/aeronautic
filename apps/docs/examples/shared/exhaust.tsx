import { Afterburner } from "@aeronautic/afterburner/react";
import type { FC } from "react";
import type { Object3D, Vector3Tuple } from "three";

/** At the petals' trailing edge, in the nozzle's anchor's frame. */
const AT_PETALS: Vector3Tuple = [0, 0, 0.08];

/** The exhaust streams down the anchor's -Z: aft. */
const AFT: Vector3Tuple = [0, 0, -1];

/** The exit inside the petals: an oval 0.76 m by 0.45 m, as a round one. */
const EXIT = { nozzleRadiusMeters: 0.29, nozzleAspect: 1.67 };

/**
 * The plume on one of the fighter's engines. Inside an `<Engine>` it sits on
 * its exhaust and runs at its throttle; elsewhere it takes a node to sit on.
 */
export const Exhaust: FC<{ target?: Object3D }> = ({ target }) => (
  <Afterburner
    target={target}
    preset="afterburner"
    position={AT_PETALS}
    direction={AFT}
    params={EXIT}
  />
);
