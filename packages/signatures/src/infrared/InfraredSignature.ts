import type { Vector3Like } from "three";
import {
  type SignatureContents,
  SignatureSquare,
} from "../signature/SignatureSquare";
import type { InfraredHeat } from "./infraredHeat";
import type { InfraredLook } from "./infraredLook";

const { fround, max, min, trunc } = Math;

const LEVELS = 256;
const LEAST_SQUARE_METERS = 1e-3;
const QUARTER_DECIBEL = 1.059_253_725_177_288_9;
const ENTRY_BYTES = 4;

/** How many temperatures a band's table has, and how far apart they are. */
export const RADIANCES = 513;
const STEP_KELVIN = 8;

/** The square meters that each byte stands for. 0 is nothing at all */
const createLevels = (): Float32Array => {
  const levels = new Float32Array(LEVELS);
  let squareMeters = LEAST_SQUARE_METERS;

  for (let level = 1; level < LEVELS; level++) {
    levels[level] = squareMeters;
    squareMeters *= QUARTER_DECIBEL;
  }

  return levels;
};

const SQUARE_METERS = /* @__PURE__ */ createLevels();

const createLook = (): InfraredLook => ({
  wattsPerSteradian: 0,
  skinWattsPerSteradian: 0,
  engineWattsPerSteradian: 0,
  plumeWattsPerSteradian: 0,
});

/** The wavelengths that a seeker of one kind sees. */
export type InfraredBand = {
  name: string;
  leastMicrometers: number;
  greatestMicrometers: number;
};

/**
 * What a seeker of one band looks at. Keep one for each, and one `heat` for all
 * of an aircraft's: it is the same whoever looks.
 */
export type InfraredSource = {
  /** The number of the aircraft's state, from `InfraredSignature.state` */
  state: number;

  /** The number of the seeker's band, from `InfraredSignature.band` */
  band: number;

  /** How hot the aircraft is, from `infraredHeat` */
  heat: InfraredHeat;
};

/** What `readInfraredSignature` found in a file. */
export type InfraredSignatureContents = SignatureContents<InfraredBand> & {
  /** By band: a blackbody's W/(m² sr) every 8 K from 0 to 4096 K */
  radiances: Float32Array;
};

/**
 * How brightly an aircraft shines in the infrared, from any side, at any
 * throttle, speed and altitude. A lookup gives the same bits as the Rust
 * reader, `aeronautic-infrared-signature`.
 * @example
 * ```ts
 * import type {
 *   InfraredSignature,
 *   InfraredSource,
 * } from "@aeronautic/signatures";
 * import type { Vector3 } from "three";
 *
 * // Toward a seeker, in the aircraft's own frame
 * export const shines = (
 *   jet: InfraredSignature,
 *   source: InfraredSource,
 *   toSeeker: Vector3,
 * ) => jet.look(source, toSeeker).wattsPerSteradian;
 * ```
 */
export class InfraredSignature extends SignatureSquare<InfraredBand> {
  protected readonly radiances: Float32Array;

  constructor(contents: InfraredSignatureContents) {
    super(contents);
    this.radiances = contents.radiances;
  }

  /**
   * How brightly a blackbody shines in a band. A decoy flare shines its
   * emissivity times this times its flame's area, `π r²`.
   * @param band The band's number, from `band`
   * @param kelvin Its temperature, up to 4096 K
   * @returns W/(m² sr)
   * @hot
   */
  radiance(band: number, kelvin: number): number {
    const last = RADIANCES - 1;
    const steps = min(max(fround(fround(kelvin) / STEP_KELVIN), 0), last);
    const before = min(trunc(steps), last - 1);
    const low = this.radiances[band * RADIANCES + before];
    const high = this.radiances[band * RADIANCES + before + 1];

    return fround(low + fround(fround(high - low) * fround(steps - before)));
  }

  /**
   * How brightly it shines toward a seeker.
   * @param source The numbers of its state and of the seeker's band, from
   *   `state` and `band`, and how hot it is, from `infraredHeat`
   * @param toward The way from the aircraft to the seeker in the aircraft's own
   *   frame, nose to -Z and +Y up. Of any length but zero
   * @param target Where to write it. Pass your own in a frame, as the default
   *   is a new object
   * @returns The target
   * @hot
   */
  look(
    source: InfraredSource,
    toward: Vector3Like,
    target: InfraredLook = createLook(),
  ): InfraredLook {
    const { state, band, heat } = source;

    this.seek(state, band, toward);

    // Rounded at each step, as the 32-bit floats of the Rust reader are
    const behind = this.radiance(band, heat.backgroundKelvin);
    const skin = this.shine(0, this.radiance(band, heat.skinKelvin) - behind);
    const engine = this.shine(
      1,
      this.radiance(band, heat.engineKelvin) - behind,
    );
    const dry = this.area(2);
    const more = fround(fround(this.area(3) - dry) * fround(heat.reheat));
    const gas = fround(fround(dry + more) * fround(heat.pressureRatio));
    const plume = fround(gas * this.radiance(band, heat.exhaustKelvin));

    target.wattsPerSteradian = fround(fround(skin + engine) + plume);
    target.skinWattsPerSteradian = skin;
    target.engineWattsPerSteradian = engine;
    target.plumeWattsPerSteradian = plume;

    return target;
  }

  /**
   * What a part shines over what is behind it, never less than nothing.
   * @hot
   */
  protected shine(part: number, radiance: number): number {
    return fround(this.area(part) * max(fround(radiance), 0));
  }

  /**
   * How large a part is from where `seek` looked: 0 is the skin, 1 the engine,
   * 2 the plume on dry thrust and 3 at full reheat.
   * @hot
   */
  protected area(part: number): number {
    const { entries } = this;
    const above = this.corner * ENTRY_BYTES + part;
    const below = above + this.side * ENTRY_BYTES;
    const first = SQUARE_METERS[entries[above]];
    const second = SQUARE_METERS[entries[above + ENTRY_BYTES]];
    const third = SQUARE_METERS[entries[below]];
    const fourth = SQUARE_METERS[entries[below + ENTRY_BYTES]];
    const over = fround(
      fround(this.weightAboveBefore * first) +
        fround(this.weightAboveAfter * second),
    );

    return fround(
      fround(over + fround(this.weightBelowBefore * third)) +
        fround(this.weightBelowAfter * fourth),
    );
  }
}
