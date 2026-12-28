import { STANDARD_GRAVITY } from "@aeronautic/core";
import type { Vector3 } from "three";
import type { PuffLook } from "../look";
import type { PuffLayer } from "../puffs/PuffLayer";
import { randomShare } from "../random";
import type { ExplosionShape, ExplosionsQuality } from "./explosionsOptions";

// An explosion as a function of its age: nothing is kept from frame to frame
// See docs/design/damage.md

/** Puffs of smoke each burning piece leaves. */
const DEBRIS_PUFFS = 9;

/** Random numbers a particle may draw. */
const DRAWS = 8;

/** Where each kind's particles start, so none shares another's numbers. */
const DEBRIS_FIRST = 1000;
const SPARKS_FIRST = 2000;

/** How long the air takes to stop a burning piece, seconds. */
const DEBRIS_SLOW_SECONDS = 0.9;

/**
 * One explosion going off.
 * @internal
 */
export type Blast = {
  /** Where, from the group's origin, world axes, metres */
  position: Vector3;
  velocity: Vector3;
  scale: number;

  /** How far the fireball reaches, or null for the settings' radius */
  reachMeters: number | null;

  /** Where its pieces start from the middle, or null for all in the middle */
  starts: Float32Array | null;
  seed: number;
  bornSeconds: number;
};

/**
 * What one is laid with.
 * @internal
 */
export type BlastContext = {
  layer: PuffLayer;
  settings: ExplosionShape & PuffLook;
  quality: ExplosionsQuality;
};

/** What every part of the one being laid shares. */
const now = { ageSeconds: 0, reachMeters: 0, x: 0, y: 0, z: 0 };

/** Which way a particle is thrown, unit length. */
const thrown = { x: 0, y: 0, z: 0 };

/** @hot */
const draw = (blast: Blast, particle: number, which: number) =>
  randomShare(blast.seed, particle * DRAWS + which);

/** @hot */
const throwParticle = (blast: Blast, particle: number) => {
  const height = draw(blast, particle, 0) * 2 - 1;
  const around = draw(blast, particle, 1) * Math.PI * 2;
  const ring = Math.sqrt(1 - height * height);

  thrown.x = ring * Math.cos(around);
  thrown.y = height;
  thrown.z = ring * Math.sin(around);
};

/** Where a piece starts, from the middle. */
const begun = { x: 0, y: 0, z: 0 };

/** Where a piece starts, and thrown outwards from there. @hot */
const beginPiece = ({ starts }: Blast, piece: number) => {
  begun.x = 0;
  begun.y = 0;
  begun.z = 0;

  if (starts === null) return;

  const at = (piece * 3) % starts.length;

  begun.x = starts[at];
  begun.y = starts[at + 1];
  begun.z = starts[at + 2];

  if (begun.x * thrown.x + begun.y * thrown.y + begun.z * thrown.z >= 0) {
    return;
  }

  thrown.x = -thrown.x;
  thrown.y = -thrown.y;
  thrown.z = -thrown.z;
};

/** How far something thrown at 1 m/s has got, the air stopping it. @hot */
const carried = (seconds: number, slowSeconds: number) =>
  slowSeconds * (1 - Math.exp(-seconds / Math.max(slowSeconds, 1e-3)));

/** Where the middle of it all is by now. @hot */
const placeMiddle = (blast: Blast, { settings }: BlastContext) => {
  const age = now.ageSeconds;
  const kept = carried(age, settings.slowSeconds);
  const wind = settings.windMetersPerSecond;
  const windX = wind[0];
  const windY = wind[1];
  const windZ = wind[2];
  const { position, velocity } = blast;

  now.reachMeters = (blast.reachMeters ?? settings.radiusMeters) * blast.scale;
  now.x = position.x + windX * age + (velocity.x - windX) * kept;
  now.y = position.y + windY * age + (velocity.y - windY) * kept;
  now.z = position.z + windZ * age + (velocity.z - windZ) * kept;
};

/** @hot */
const layFlash = ({ layer, settings }: BlastContext) => {
  const share = now.ageSeconds / Math.max(settings.flashSeconds, 1e-3);

  if (share >= 1) return;

  const { puff } = layer;

  puff.position.set(now.x, now.y, now.z);
  puff.axis.set(0, 0, 0);
  puff.radiusMeters = now.reachMeters * (2.6 + 1.6 * share);
  puff.heat = settings.flashBrightness * (1 - share) ** 2;
  puff.isGlow = true;
  layer.add();
};

/** One ball of the fireball, then of the smoke it turns to. @hot */
const layFireball = (blast: Blast, index: number, context: BlastContext) => {
  const { layer, settings } = context;
  const { puff } = layer;
  const age = now.ageSeconds;
  const life = settings.smokeSeconds * (0.6 + 0.4 * draw(blast, index, 2));
  const share = age / life;

  if (share >= 1) return;

  throwParticle(blast, index);

  const size = draw(blast, index, 3);
  const fast = 1 - Math.exp(-age / 0.08);
  const slow = 1 - Math.exp(-age / 2.5);
  const from = Math.cbrt(draw(blast, index, 4)) * now.reachMeters * 0.62;
  const reach = from * (fast + 0.45 * slow);
  const rise =
    settings.riseMetersPerSecond *
    (0.75 + 0.5 * draw(blast, index, 5)) *
    (age - carried(age, 1));
  const burn = settings.fireSeconds * (0.55 + 0.45 * draw(blast, index, 6));

  puff.position.set(
    now.x + thrown.x * reach,
    now.y + (thrown.y * 0.85 + 0.12) * reach + rise,
    now.z + thrown.z * reach,
  );
  puff.radiusMeters =
    now.reachMeters *
    (0.3 + 0.2 * size) *
    (0.3 + 0.7 * fast + 0.35 * slow + 0.5 * share);
  puff.heat = Math.max(1 - (age / Math.max(burn, 1e-3)) ** 1.6, 0);
  puff.opacity = settings.smokeOpacity * (1 - share ** 1.6);
  puff.erosion = share * 0.85;
  puff.faded = Math.min(share * 1.5, 1);
  puff.seed = draw(blast, index, 7) + age * 0.012;
  layer.add();
};

/** Where a burning piece is, so long after it was thrown. @hot */
const placeDebris = (
  blast: Blast,
  piece: number,
  seconds: number,
  target: Vector3,
) => {
  const speed = now.reachMeters * (2 + 1.8 * draw(blast, piece, 2));
  const reach = speed * carried(seconds, DEBRIS_SLOW_SECONDS);

  return target.set(
    now.x + begun.x + thrown.x * reach,
    now.y +
      begun.y +
      (Math.abs(thrown.y) * 0.9 + 0.1) * reach -
      0.35 * STANDARD_GRAVITY * seconds * seconds,
    now.z + begun.z + thrown.z * reach,
  );
};

/** The smoke a burning piece leaves, a stretch at a time. @hot */
const layDebris = (blast: Blast, piece: number, context: BlastContext) => {
  const { layer, settings } = context;
  const { puff } = layer;
  const flies = 0.8 + 0.6 * draw(blast, piece, 3);
  const life = settings.smokeSeconds * 0.45;

  throwParticle(blast, piece);
  beginPiece(blast, piece - DEBRIS_FIRST);

  for (let index = 0; index < DEBRIS_PUFFS; index++) {
    const start = (flies * index) / DEBRIS_PUFFS;
    const own = now.ageSeconds - start;
    const share = own / life;

    if (own <= 0) return;
    if (share >= 1) continue;

    const end = Math.min(start + flies / DEBRIS_PUFFS, now.ageSeconds);
    const thin = 1 - (0.65 * index) / DEBRIS_PUFFS;

    // From where it was to where it is: the middle, and half the way
    placeDebris(blast, piece, end, puff.position);
    placeDebris(blast, piece, start, puff.axis);
    puff.axis.sub(puff.position).multiplyScalar(-0.5);
    puff.position.sub(puff.axis);
    puff.radiusMeters =
      now.reachMeters * 0.085 * thin * (1 + 1.6 * (1 - Math.exp(-own / 1.5)));
    puff.heat = Math.max(1 - own / 0.45, 0) * 0.9;
    puff.opacity = settings.smokeOpacity * 0.85 * (1 - share) ** 1.5;
    puff.erosion = 0.15 + share * 0.8;
    puff.faded = Math.min(share * 1.4, 1);
    puff.seed = draw(blast, piece + index * 31, 7);
    layer.add();
  }
};

/** @hot */
const laySpark = (blast: Blast, spark: number, { layer }: BlastContext) => {
  const { puff } = layer;
  const age = now.ageSeconds;
  const life = 0.5 + 1.1 * draw(blast, spark, 2);

  if (age >= life) return;

  throwParticle(blast, spark);
  beginPiece(blast, spark - SPARKS_FIRST);

  const speed = now.reachMeters * (2.5 + 4 * draw(blast, spark, 3));
  const reach = speed * carried(age, 0.6);
  const pace = speed * Math.exp(-age / 0.6);

  puff.position.set(
    now.x + begun.x + thrown.x * reach,
    now.y + begun.y + thrown.y * reach - 0.5 * STANDARD_GRAVITY * age * age,
    now.z + begun.z + thrown.z * reach,
  );
  puff.axis
    .set(
      thrown.x * pace,
      thrown.y * pace - STANDARD_GRAVITY * age,
      thrown.z * pace,
    )
    .multiplyScalar(0.012);
  puff.radiusMeters = now.reachMeters * 0.016;
  puff.heat = 2 * (1 - age / life);
  puff.isGlow = true;
  layer.add();
};

/**
 * Lay every puff of one explosion.
 * @param blast The explosion
 * @param ageSeconds How long since it went off
 * @param context What it is laid with
 * @hot
 * @internal
 */
export const layExplosion = (
  blast: Blast,
  ageSeconds: number,
  context: BlastContext,
) => {
  const { quality, layer } = context;

  now.ageSeconds = ageSeconds;
  placeMiddle(blast, context);
  layFlash(context);
  layer.puff.isGlow = false;
  layer.puff.axis.set(0, 0, 0);

  for (let index = 0; index < quality.puffs; index++) {
    layFireball(blast, index, context);
  }

  for (let index = 0; index < quality.debris; index++) {
    layDebris(blast, DEBRIS_FIRST + index, context);
  }

  for (let index = 0; index < quality.sparks; index++) {
    laySpark(blast, SPARKS_FIRST + index, context);
  }

  layer.puff.isGlow = false;
};

/**
 * Where an explosion's light is, and how bright.
 * @param blast The explosion
 * @param ageSeconds How long since it went off
 * @param context What it is laid with
 * @param target Where to write its place, from the group's origin
 * @returns Its intensity, candela in the scene's units
 * @hot
 * @internal
 */
export const lightExplosion = (
  blast: Blast,
  ageSeconds: number,
  context: BlastContext,
  target: Vector3,
): number => {
  const { settings } = context;
  const burnt = ageSeconds / Math.max(settings.fireSeconds, 1e-3);

  now.ageSeconds = ageSeconds;
  placeMiddle(blast, context);
  target.set(now.x, now.y, now.z);

  const size = now.reachMeters / Math.max(settings.radiusMeters, 1e-3);

  return settings.lightIntensity * size ** 2 * Math.max(1 - burnt, 0) ** 2;
};

/**
 * The most puffs so many explosions take.
 * @param quality How much is drawn
 * @returns The count
 * @internal
 */
export const explosionPuffs = ({
  explosions,
  puffs,
  debris,
  sparks,
}: ExplosionsQuality) =>
  explosions * (1 + puffs + debris * DEBRIS_PUFFS + sparks);
