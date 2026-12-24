import {
  CLOUD_MAXIMUM_OPTICAL_DEPTH,
  cloudDiffuseTransmittance,
} from "@earthkit/clouds";
import type { WeatherState } from "@earthkit/weather";
import { MathUtils } from "three";

/** What a layer covers where it starts to be a deck, and where it is one. */
const BROKEN_COVER = 0.5;
const UNBROKEN_COVER = 0.9;

/**
 * As earthkit draws heaped clouds: how much denser they are than the layer's
 * mean, and how much of that is left between their lumps.
 */
const HEAPED_DENSITY = 3 * 0.55;

/** The top of a deck, over which its light gives way to the open sky's. */
const TOP_SHARE = 0.1;

type Deck = Pick<
  WeatherState,
  | "cloudType"
  | "cloudCover"
  | "cloudDensityScale"
  | "cloudAltitudeMeters"
  | "cloudThicknessMeters"
>;

/**
 * The light all round inside a storm's deck, as earthkit lights its clouds:
 * what falls on the top fades in a line to the base, so halfway up it is far
 * brighter than underneath.
 * @returns The mean radiance, per unit of illuminance on the deck's top: 0
 * outside it, and in clouds too thin or broken to fly long in
 */
export const radianceInsideDeck = (deck: Deck, heightMeters: number) => {
  const height =
    (heightMeters - deck.cloudAltitudeMeters) / deck.cloudThicknessMeters;

  if (deck.cloudType !== "cumulus" || height < 0 || height > 1) return 0;

  const opticalDepth =
    CLOUD_MAXIMUM_OPTICAL_DEPTH *
    deck.cloudDensityScale *
    deck.cloudCover ** 2 *
    HEAPED_DENSITY;
  const through = cloudDiffuseTransmittance(opticalDepth);
  // The two-stream solution: 2 at the base, and 4 / through at the top
  const rise = 4 * (1 / through - 1) * height;
  const unbroken = MathUtils.smoothstep(
    deck.cloudCover,
    BROKEN_COVER,
    UNBROKEN_COVER,
  );
  const belowTop = 1 - MathUtils.smoothstep(height, 1 - TOP_SHARE, 1);

  return (((2 + rise) * through) / (4 * Math.PI)) * unbroken * belowTop;
};
