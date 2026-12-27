import {
  CLOUD_MAXIMUM_OPTICAL_DEPTH,
  cloudDiffuseTransmittance,
} from "@earthkit/clouds";
import type { WeatherState } from "@earthkit/weather";
import { MathUtils } from "three";

const { smoothstep } = MathUtils;

/** What a layer covers where it starts to be a deck, and where it is one. */
const BROKEN_COVER = 0.5;
const UNBROKEN_COVER = 0.9;

/**
 * As earthkit draws heaped clouds: how much denser they are than the layer's
 * mean, and how much of that is left between their lumps.
 */
const HEAPED_DENSITY = 3 * 0.55;

/**
 * Where heaped clouds start to top out, as shares of their layer's thickness,
 * and where the last of them have: seen, few reach the layer's own top.
 */
const FIRST_TOPS = 2 / 3;
const LAST_TOPS = 0.9;

/** How far up into the deck the last of the sun's beam goes, as a share. */
const BEAM_GONE = 1 / 12;

/** Under a flat deck's top, where earthkit starts to clear the sky. */
const CLEARING_METERS = 500;

type Deck = Pick<
  WeatherState,
  | "cloudType"
  | "cloudCover"
  | "cloudDensityScale"
  | "cloudAltitudeMeters"
  | "cloudThicknessMeters"
>;

const heightIn = (deck: Deck, heightMeters: number) =>
  (heightMeters - deck.cloudAltitudeMeters) / deck.cloudThicknessMeters;

/** How far a layer is a storm's: heaped, and with no gaps to speak of. */
const stormShare = (deck: Deck) =>
  deck.cloudType === "cumulus"
    ? smoothstep(deck.cloudCover, BROKEN_COVER, UNBROKEN_COVER)
    : 0;

/**
 * How far the clouds are below: 0 under them, 1 over them all, in open sky.
 * @param topMeters The top of the clouds, `atmosphere.overcastTopMeters`
 */
export const openShareAt = (
  deck: Deck,
  topMeters: number,
  heightMeters: number,
) =>
  MathUtils.lerp(
    smoothstep(heightMeters, topMeters - CLEARING_METERS, topMeters),
    smoothstep(heightIn(deck, heightMeters), FIRST_TOPS, LAST_TOPS),
    stormShare(deck),
  );

/** How much of the sun's beam a storm's deck keeps out at a height in it. */
export const beamLostInDeck = (deck: Deck, heightMeters: number) =>
  smoothstep(heightIn(deck, heightMeters), 0, BEAM_GONE) * stormShare(deck);

/**
 * The light all round inside a storm's deck, as earthkit lights its clouds:
 * what falls on the top fades in a line to the base, so halfway up it is far
 * brighter than underneath.
 * @returns The mean radiance, per unit of illuminance on the deck's top: 0
 * under it, and in clouds too thin or broken to fly long in
 */
export const radianceInsideDeck = (deck: Deck, heightMeters: number) => {
  const height = MathUtils.clamp(heightIn(deck, heightMeters), 0, 1);

  if (height === 0) return 0;

  const opticalDepth =
    CLOUD_MAXIMUM_OPTICAL_DEPTH *
    deck.cloudDensityScale *
    deck.cloudCover ** 2 *
    HEAPED_DENSITY;
  const through = cloudDiffuseTransmittance(opticalDepth);
  // The two-stream solution: 2 at the base, and 4 / through at the top
  const rise = 4 * (1 / through - 1) * height;

  return (((2 + rise) * through) / (4 * Math.PI)) * stormShare(deck);
};
