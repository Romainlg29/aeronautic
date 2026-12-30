import { STANDARD_GRAVITY } from "@aeronautic/core";
import { RESULT, STATE } from "../stateLayout";
import type { BodyContacts } from "../types";
import { ground } from "./ground";
import { force, mass, moment } from "./loads";

// The skin on the ground: its belly, its tail, a wing's tip
// See docs/design/flight-model.md

/** How stiff the skin is for what it carries, 1/s²: 1 cm for its weight */
const STIFFNESS = STANDARD_GRAVITY / 0.01;

/** What it takes out of a bounce, 1/s: about all of it */
const DAMPING = 50;

/**
 * Metal sliding on a runway, over its load. Aluminium skins measured about
 * 0.2, and carbon ones 0.1 to 0.15 (NASA TP-2520)
 */
const SCRAPE_FRICTION = 0.2;

/** Which points are in the ground, the first `countDown` of them, and how deep */
const down = { points: new Uint16Array(256), depths: new Float64Array(256) };

/**
 * Find the points that are in the ground, into `down`.
 * @returns How many
 * @hot
 */
const countDown = ({ places, reachMeters }: BodyContacts): number => {
  const { heightMeters, right, up, aft } = ground;

  // In the air this is all there is to it
  if (heightMeters > reachMeters) return 0;

  const { points, depths } = down;
  let count = 0;

  for (let at = 0; at < places.length && count < points.length; at += 3) {
    const height =
      heightMeters +
      right * places[at] +
      up * places[at + 1] +
      aft * places[at + 2];

    if (height < 0) {
      points[count] = at / 3;
      depths[count] = -height;
      count++;
    }
  }

  return count;
};

/**
 * How heavy the aircraft is to a push at a point along some way: less than all
 * of it, as it turns too.
 * @param x The point, right, up and aft
 * @param y And up
 * @param z And aft
 * @param way Which way, a unit long
 * @hot
 */
const massAlong = (
  x: number,
  y: number,
  z: number,
  way: { right: number; up: number; aft: number },
): number => {
  const { inertia } = mass;
  const turnX = y * way.aft - z * way.up;
  const turnY = z * way.right - x * way.aft;
  const turnZ = x * way.up - y * way.right;

  return (
    1 /
    (1 / mass.kilograms +
      (turnX * turnX) / inertia[0] +
      (turnY * turnY) / inertia[1] +
      (turnZ * turnZ) / inertia[2])
  );
};

/** How a point slides along the ground: a way a unit long, and how fast */
const slide = { right: 0, up: 0, aft: 0, speed: 0 };

/** What the step being worked out is held within: 1/s², 1/s and of the load */
const most = { stiffness: 0, damping: 0, friction: 0 };

/**
 * Push where a point is in the ground, and hold it back along it.
 * @param slot The state, and where the results go
 * @param contacts The points
 * @param nth Which of those in the ground
 * @param share What the point is pushed with of what it would be by itself
 * @hot
 */
const scrape = (
  slot: { state: Float64Array; at: number; results: Float64Array; to: number },
  { places }: BodyContacts,
  nth: number,
  share: number,
) => {
  const { state, results, to } = slot;
  const index = down.points[nth];
  const depth = down.depths[nth];
  const x = places[index * 3];
  const y = places[index * 3 + 1];
  const z = places[index * 3 + 2];
  const turnX = state[slot.at + STATE.turn];
  const turnY = state[slot.at + STATE.turn + 1];
  const turnZ = state[slot.at + STATE.turn + 2];
  const right = ground.speedRight + turnY * z - turnZ * y;
  const up = ground.speedUp + turnZ * x - turnX * z;
  const aft = ground.speedAft + turnX * y - turnY * x;
  const sinking = -(right * ground.right + up * ground.up + aft * ground.aft);
  const load =
    share *
    massAlong(x, y, z, ground) *
    Math.max(most.stiffness * depth + most.damping * sinking, 0);

  results[to + RESULT.impact] = Math.max(results[to + RESULT.impact], sinking);

  if (load > results[to + RESULT.scrapeLoad]) {
    results[to + RESULT.scrapeLoad] = load;
    results[to + RESULT.scrapePoint] = index;
  }

  slide.right = right + sinking * ground.right;
  slide.up = up + sinking * ground.up;
  slide.aft = aft + sinking * ground.aft;
  slide.speed = Math.sqrt(
    slide.right * slide.right + slide.up * slide.up + slide.aft * slide.aft,
  );

  const across = Math.max(slide.speed, 1e-9);

  slide.right /= across;
  slide.up /= across;
  slide.aft /= across;

  // Never more than would stop it, or it would shake where it lies
  const held = Math.min(
    most.friction * load,
    share * massAlong(x, y, z, slide) * most.damping * slide.speed,
  );
  const pushRight = load * ground.right - held * slide.right;
  const pushUp = load * ground.up - held * slide.up;
  const pushAft = load * ground.aft - held * slide.aft;

  force[0] += pushRight;
  force[1] += pushUp;
  force[2] += pushAft;
  moment[0] += y * pushAft - z * pushUp;
  moment[1] += z * pushRight - x * pushAft;
  moment[2] += x * pushUp - y * pushRight;
};

/**
 * Forget what touched before a frame's first step: its results are the frame's.
 * @param results Every aircraft's
 * @param to Where this one's are
 * @hot
 * @internal
 */
export const clearScrapes = (results: Float64Array, to: number) => {
  results[to + RESULT.scrapeLoad] = 0;
  results[to + RESULT.scrapePoint] = -1;
  results[to + RESULT.impact] = 0;
};

/**
 * Add what the ground does to an aircraft through its skin, and write where it
 * is hit the hardest.
 * @param contacts What of it the ground can touch, or null if nobody said
 * @param slot Its state, and where the results go
 * @param grip The most the ground holds a tire with: ice holds metal no better
 * @param deltaSeconds How long the step is
 * @hot
 * @internal
 */
export const addScrapes = (
  contacts: BodyContacts | null,
  slot: { state: Float64Array; at: number; results: Float64Array; to: number },
  grip: number,
  deltaSeconds: number,
) => {
  const count = contacts && ground.isThere ? countDown(contacts) : 0;

  slot.results[slot.to + RESULT.pointsOnGround] = count;
  if (!contacts || count === 0) return;

  // As much as a step this long can take without overshooting
  most.stiffness = Math.min(STIFFNESS, 0.25 / (deltaSeconds * deltaSeconds));
  most.damping = Math.min(DAMPING, 0.5 / deltaSeconds);

  most.friction = Math.min(SCRAPE_FRICTION, grip);

  for (let nth = 0; nth < count; nth++) {
    scrape(slot, contacts, nth, 1 / count);
  }
};
