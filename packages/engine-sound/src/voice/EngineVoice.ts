import { createBuzz, createWhine } from "./loops";
import { SourceVoice } from "./SourceVoice";

const JET_PARTS = ["fine", "large", "crackle", "shock"] as const;

/** Every part, the jet's first. */
const VOICE_PARTS = [...JET_PARTS, "hiss", "whine", "buzz"] as const;

/** What the voice is made of, by name. @internal */
export type VoicePart = (typeof VOICE_PARTS)[number];

/**
 * One engine's voice: its jet's loops, its fan's and its tones.
 * @internal
 */
export class EngineVoice extends SourceVoice<VoicePart> {
  protected readonly _blades: number;

  /**
   * @param output What it is heard through
   * @param blades How many blades its fan has
   * @param place Which engine it is, so that two do not play the same noise
   */
  constructor(output: AudioNode, blades: number, place: number) {
    super(output, place);
    this._blades = blades;
  }

  addPart(): boolean {
    const parts = this._blades > 0 ? VOICE_PARTS : JET_PARTS;
    const part = parts[this._players.size];

    if (part === undefined) return false;

    if (part === "whine") this.playTone(part, createWhine(this._context));
    else if (part === "buzz") {
      this.playTone(part, createBuzz(this._context, this._blades, this._place));
    } else {
      // The crackle is made from the large eddies' loop, so half of it on
      this.playLoop(part, part, part === "crackle" ? 0.5 : 0);
    }

    return true;
  }

  /** @hot */
  silence() {
    for (const part of VOICE_PARTS) this.play(part, 0, 1);
  }
}
