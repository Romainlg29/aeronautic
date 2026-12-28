import { BLADE_HARMONICS } from "../blades/bladeNoiseTypes";
import { PANNED } from "./hearing";
import { GLIDE_SECONDS, SourceVoice, TRIM } from "./SourceVoice";

// Turning blades in the audio graph: the rush, and a sine a harmonic
// See docs/design/engine-sound.md, "Blades"

/** The passing the sines have when nothing bends them */
const PASSING_HERTZ = 20;

/** Fainter than this, under full scale, is not played */
const FAINTEST_GAIN = 1e-5;

/** Long enough for one start to reach the audio thread before it is due */
const START_SECONDS = 0.05;

/** A harmonic of the blades' passing. */
type Harmonic = { tone: OscillatorNode; gain: GainNode; isHeard: boolean };

/**
 * One propeller's or rotor's voice.
 * @internal
 */
export class BladeVoice extends SourceVoice<"rush"> {
  protected readonly _harmonics: Harmonic[] = [];

  /** Bends every harmonic at once, so that they stay in step: in cents */
  protected _bend: ConstantSourceNode | null = null;

  addPart(): boolean {
    if (!this._players.has("rush")) this.playLoop("rush");
    else if (this._bend !== null) return false;
    else this.playHarmonics();

    return true;
  }

  /**
   * Turn the blades.
   * @param passingHertz How often one goes by, as heard
   * @hot
   */
  turn(passingHertz: number) {
    if (!(passingHertz > 0)) return;

    const trimmed = passingHertz / (1 + TRIM * this._place);

    this._bend?.offset.setTargetAtTime(
      1200 * Math.log2(trimmed / PASSING_HERTZ),
      this._context.currentTime,
      GLIDE_SECONDS,
    );
  }

  /**
   * Play a harmonic at a level.
   * @param index Which one, the passing's being 0
   * @param gain Its root mean square, full scale being one
   * @hot
   */
  playHarmonic(index: number, gain: number) {
    // Not made yet: the first frames play none
    if (index >= this._harmonics.length) return;

    const harmonic = this._harmonics[index];
    const isHeard = gain > FAINTEST_GAIN;

    if (!isHeard && !harmonic.isHeard) return;

    harmonic.isHeard = isHeard;
    harmonic.gain.gain.setTargetAtTime(
      isHeard ? PANNED * Math.SQRT2 * gain : 0,
      this._context.currentTime,
      GLIDE_SECONDS,
    );
  }

  /** @hot */
  silence() {
    this.play("rush", 0, 1);

    for (let index = 0; index < BLADE_HARMONICS; index++) {
      this.playHarmonic(index, 0);
    }
  }

  override dispose() {
    for (const { tone, gain } of this._harmonics) {
      tone.stop();
      tone.disconnect();
      gain.disconnect();
    }

    this._harmonics.length = 0;
    this._bend?.stop();
    this._bend?.disconnect();
    this._bend = null;
    super.dispose();
  }

  /** Started at one instant, they add up to a pulse a blade */
  protected playHarmonics() {
    const { _context: context } = this;
    const start = context.currentTime + START_SECONDS;
    const bend = context.createConstantSource();

    bend.offset.value = 0;
    bend.start(start);
    this._bend = bend;

    for (let index = 0; index < BLADE_HARMONICS; index++) {
      const tone = context.createOscillator();
      const gain = this.createGain();

      tone.frequency.value = (index + 1) * PASSING_HERTZ;
      bend.connect(tone.detune);
      tone.connect(gain);
      tone.start(start);
      this._harmonics.push({ tone, gain, isHeard: false });
    }
  }
}
