import { PANNED, ROUND_THE_HEAD } from "./hearing";
import { getLoop, loopHertz, type LoopName } from "./loops";

// One source in the audio graph: its loops and tones, each at its level and
// pitch, through what the air takes, from where they come
// See docs/design/engine-sound.md

/** How long a level or a pitch takes to get there: a frame or two. @internal */
export const GLIDE_SECONDS = 0.03;

/** A filter's Q, which Web Audio reads in decibels: a half. */
const HALF_Q_DECIBELS = -6.02;

/** No two sources turn alike: this far apart, so they beat. @internal */
export const TRIM = 0.004;

/** A source, and its level. */
type Player = {
  source: AudioBufferSourceNode | OscillatorNode;
  gain: GainNode;

  /** What sets its pitch, and the pitch it has at one */
  pitch: AudioParam;
  hertz: number;
};

/**
 * One source's voice.
 * @internal
 */
export abstract class SourceVoice<Part extends string = string> {
  protected readonly _context: BaseAudioContext;
  protected readonly _place: number;
  protected readonly _players = new Map<Part, Player>();
  protected readonly _filters: [BiquadFilterNode, BiquadFilterNode];
  protected readonly _panner: PannerNode;
  protected readonly _around: GainNode;

  /**
   * @param output What it is heard through
   * @param place Which source it is, so that two do not play the same noise
   */
  constructor(output: AudioNode, place: number) {
    const { context } = output;

    this._context = context;
    this._place = place;
    this._panner = context.createPanner();
    this._panner.panningModel = "equalpower";
    // How loud it is comes from the source, so distance takes nothing here
    this._panner.rolloffFactor = 0;
    this._filters = [this.createFilter(), this.createFilter()];
    this._filters[0].connect(this._filters[1]);
    this._filters[1].connect(this._panner);
    this._around = context.createGain();
    this._around.gain.value = ROUND_THE_HEAD / PANNED;
    this._filters[1].connect(this._around);
    this._around.connect(output);
    this._panner.connect(output);
  }

  /**
   * Add the next of its parts. Its noise is made the first time it is needed,
   * so one is added a frame.
   * @returns Whether there was one to add
   */
  abstract addPart(): boolean;

  /** Play nothing. @hot */
  abstract silence(): void;

  /**
   * Play a part at a level and a pitch.
   * @param part Which part
   * @param gain Its root mean square, full scale being one
   * @param hertz Where it peaks
   * @hot
   */
  play(part: Part, gain: number, hertz: number) {
    const player = this._players.get(part);

    if (!player) return;

    const now = this._context.currentTime;

    player.gain.gain.setTargetAtTime(PANNED * gain, now, GLIDE_SECONDS);

    if (gain > 0) {
      player.pitch.setTargetAtTime(hertz / player.hertz, now, GLIDE_SECONDS);
    }
  }

  /**
   * Put it somewhere, behind so much air.
   * @param position Where it is heard from, in the listener's world
   * @param cutoffHertz Where the air cuts it
   * @hot
   */
  place(position: { x: number; y: number; z: number }, cutoffHertz: number) {
    const now = this._context.currentTime;
    const cutoff = Math.min(cutoffHertz, this._context.sampleRate / 2);

    this._filters[0].frequency.setTargetAtTime(cutoff, now, GLIDE_SECONDS);
    this._filters[1].frequency.setTargetAtTime(cutoff, now, GLIDE_SECONDS);
    this._panner.positionX.setTargetAtTime(position.x, now, GLIDE_SECONDS);
    this._panner.positionY.setTargetAtTime(position.y, now, GLIDE_SECONDS);
    this._panner.positionZ.setTargetAtTime(position.z, now, GLIDE_SECONDS);
  }

  /** Stop it, and take it out of the graph */
  dispose() {
    for (const { source, gain } of this._players.values()) {
      source.stop();
      source.disconnect();
      gain.disconnect();
    }

    this._players.clear();
    for (const filter of this._filters) filter.disconnect();
    this._panner.disconnect();
    this._around.disconnect();
  }

  protected createFilter(): BiquadFilterNode {
    const filter = this._context.createBiquadFilter();

    filter.type = "lowpass";
    filter.Q.value = HALF_Q_DECIBELS;

    return filter;
  }

  protected createGain(): GainNode {
    const gain = this._context.createGain();

    gain.gain.value = 0;
    gain.connect(this._filters[0]);

    return gain;
  }

  protected playLoop(part: Part & LoopName) {
    const source = this._context.createBufferSource();
    const gain = this.createGain();
    const buffer = getLoop(this._context, part);

    source.buffer = buffer;
    source.loop = true;
    source.connect(gain);

    // A golden share of the loop on from the last engine, never near another;
    // the crackle is made from the large eddies' loop, so half a loop from it
    const share = this._place * 0.618 + (part === "crackle" ? 0.5 : 0);

    source.start(0, (share % 1) * buffer.duration);
    this._players.set(part, {
      source,
      gain,
      pitch: source.playbackRate,
      hertz: loopHertz(part),
    });
  }

  protected playTone(part: Part, wave: PeriodicWave) {
    const source = this._context.createOscillator();
    const gain = this.createGain();

    source.setPeriodicWave(wave);
    source.connect(gain);
    source.start();
    this._players.set(part, {
      source,
      gain,
      pitch: source.frequency,
      hertz: 1 + TRIM * this._place,
    });
  }
}
