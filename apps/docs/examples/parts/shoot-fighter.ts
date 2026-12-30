import type { HitMap, HitMapHit } from "@aeronautic/damage";
import { type Ray, Vector3 } from "three";

/** How far a round or a fragment goes on into the aircraft, meters. */
const DEEP_METERS = 1.5;

/** How far a round flies, meters. */
const RANGE_METERS = 200;

/** How many times it may pass from one part to another. */
const MOST_WALLS = 8;

/** Everything a shot goes through, the skin first. */
export type Shot = { position: Vector3; parts: string[] };

/**
 * A round along a ray in the model's own frame: the part it hits, and each one
 * after that within reach behind it.
 */
export const shoot = (jet: HitMap, ray: Ray): Shot | null => {
  const shot = { state: jet.state("clean"), beyond: -1 };
  const first = jet.trace(
    shot,
    ray.origin,
    ray.at(RANGE_METERS, new Vector3()),
  );

  if (!first) return null;

  const position = first.position.clone();
  const end = position.clone().addScaledVector(ray.direction, DEEP_METERS);
  const parts = new Set<string>();
  let hit: HitMapHit | null = first;

  for (let walls = 0; hit && walls < MOST_WALLS; walls++) {
    parts.add(jet.parts[hit.part]);
    shot.beyond = hit.part;
    hit = jet.trace(shot, hit.position, end);
  }

  return { position, parts: [...parts] };
};

/** The parts a burst's fragments reach most, and how many reach each. */
export const burstOn = (jet: HitMap, at: Vector3): string[] => {
  const hits = jet.burst(
    { state: jet.state("clean"), rays: 1000, depthMeters: DEEP_METERS },
    at,
  );

  return [...hits.entries()]
    .filter(([, count]) => count >= 1)
    .toSorted(([, one], [, other]) => other - one)
    .slice(0, 5)
    .map(([part, count]) => `${jet.parts[part]} ${Math.round(count)}`);
};
