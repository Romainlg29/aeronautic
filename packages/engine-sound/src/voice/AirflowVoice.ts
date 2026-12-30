import type { AirflowVoiceName } from "../airflow/airflowSources";
import { FAINTEST_GAIN } from "./hearing";
import { createHowl, type LoopName } from "./loops";
import { GLIDE_SECONDS, SourceVoice } from "./SourceVoice";

// The wind on an airframe in the audio graph. Its noises are the jets' loops,
// at other pitches: docs/design/engine-sound.md, "The wind on the airframe"

type Place = { x: number; y: number; z: number };

/** What each plays, and where it starts in it, so that no two are alike. */
const NOISES = new Map<AirflowVoiceName, { loop: LoopName; share: number }>([
  ["edge", { loop: "large", share: 0.17 }],
  ["leg", { loop: "large", share: 0.41 }],
  ["opening", { loop: "large", share: 0.73 }],
  ["flaps", { loop: "fine", share: 0.23 }],
  ["wheels", { loop: "fine", share: 0.67 }],
]);

/** A part stops once it is fainter than it starts at, or it would flicker. */
const STARTING_GAIN = 2 * FAINTEST_GAIN;

/** Long enough for a part to fade before it is stopped. */
const STOP_SECONDS = 8 * GLIDE_SECONDS;

/**
 * The voice of the wind on one airframe. Only what is heard is in the graph: a
 * gear that is up, or an aircraft far off, costs the audio thread nothing.
 * @internal
 */
export class AirflowVoice extends SourceVoice<AirflowVoiceName> {
  /** What was too faint until now, to be started one a frame */
  protected readonly _waiting = new Set<AirflowVoiceName>();

  addPart(): boolean {
    for (const part of this._waiting) {
      const noise = NOISES.get(part);

      this._waiting.delete(part);

      if (noise) this.playLoop(part, noise.loop, noise.share);
      else this.playTone(part, createHowl(this._context));

      return true;
    }

    return false;
  }

  /** @hot */
  override play(part: AirflowVoiceName, gain: number, hertz: number) {
    if (this._players.has(part)) {
      if (gain > FAINTEST_GAIN) super.play(part, gain, hertz);
      else this.stop(part);
    } else if (gain > STARTING_GAIN) this._waiting.add(part);
    else this._waiting.delete(part);
  }

  /** @hot */
  override place(position: Place, cutoffHertz: number) {
    if (this._players.size > 0) super.place(position, cutoffHertz);
  }

  /** @hot */
  silence() {
    this._waiting.clear();
    for (const part of this._players.keys()) this.stop(part);
  }

  /** Fade a part, and take it out of the graph once it has. */
  protected stop(part: AirflowVoiceName) {
    const player = this._players.get(part);

    if (!player) return;

    const { source, gain } = player;
    const now = this._context.currentTime;

    gain.gain.setTargetAtTime(0, now, GLIDE_SECONDS);
    source.addEventListener("ended", () => gain.disconnect());
    source.stop(now + STOP_SECONDS);
    this._players.delete(part);
  }
}
