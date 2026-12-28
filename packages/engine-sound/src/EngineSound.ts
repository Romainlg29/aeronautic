import {
  canonicalFrame,
  Flight,
  pickSettings,
  StatefulEffect,
  takeSettings,
} from "@aeronautic/core";
import { Quaternion, type AudioListener, type Object3D } from "three";
import type { EngineSoundBoomOptions } from "./boom/boomOptions";
import { MountedBoom } from "./boom/MountedBoom";
import {
  defaultEngineSoundLook,
  defaultEngineSoundSettings,
  type EngineSoundFrame,
  type EngineSoundLook,
  type EngineSoundNozzleOptions,
  type EngineSoundOptions,
  type EngineSoundSettings,
  type EngineSoundState,
  type MountedNozzle,
} from "./engineSoundOptions";
import { hearEngines, silence } from "./hearEngines";
import { Movement } from "./Movement";
import { MountedEngine } from "./MountedEngine";
import { EngineVoice } from "./voice/EngineVoice";

// After this long without a frame it fades, as a hidden tab draws none
const HOLD_SECONDS = 0.4;
const FADE_SECONDS = 0.1;

/**
 * One aircraft's engines, heard: the roar and the crackle of the jet, its
 * shocks, the fan's whine and buzz-saw. And its airframe's sonic boom.
 *
 * Give it the aircraft's `object` and three's `AudioListener`, on the camera,
 * and call `update` once a frame. The browser holds all sound until the page
 * is clicked: call `resume` then.
 * @example
 * ```tsx
 * import { EngineSound } from "@aeronautic/engine-sound";
 * import { AudioListener, Group, PerspectiveCamera } from "three";
 *
 * const camera = new PerspectiveCamera();
 * const listener = new AudioListener();
 * const jet = new Group();
 *
 * camera.add(listener);
 *
 * const sound = new EngineSound({
 *   object: jet,
 *   listener,
 *   nozzles: [{ at: [0, 0, 7], preset: "fighter" }],
 *   throttle: 1.1,
 * });
 *
 * addEventListener("pointerdown", () => void sound.resume(), { once: true });
 *
 * export const frame = (deltaSeconds: number) => sound.update(deltaSeconds);
 * ```
 */
export class EngineSound extends StatefulEffect<EngineSoundState> {
  /** The aircraft. null is silence */
  object: Object3D | null;

  /** How fast the scene runs, 1 being real time. At 0 it is silent */
  timeScale = 1;

  /** The flight read every frame. null reads only the settings */
  flight: Flight | null;

  protected _settings!: EngineSoundSettings;
  protected _state: EngineSoundState = { isPlaying: false };
  protected _listener: AudioListener | null = null;
  protected _placed = 0;

  // What the settings say of the flight, for when there is none
  protected readonly _ownFlight = new Flight();

  /** What everything is heard through. @internal */
  _output: GainNode | null = null;

  /** @internal */
  _look!: EngineSoundLook;

  /** @internal */
  readonly _engines: MountedEngine[] = [];

  /** @internal */
  _boom: MountedBoom | null = null;

  /** @internal */
  readonly _movement = new Movement();

  /** How the canonical frame is turned on the object. @internal */
  readonly _frame = new Quaternion();

  /** @internal */
  _soundPressureDecibels = -Infinity;

  constructor(options: EngineSoundOptions = {}) {
    super();
    this.object = options.object ?? null;
    this.flight = options.flight ?? null;
    this.setSettings(options);
    this.setFrame(options.frame ?? {});

    for (const nozzle of options.nozzles ?? []) this.addNozzle(nozzle);

    this.setBoom(options.boom ?? null);
    this.setListener(options.listener ?? null);
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<EngineSoundSettings> {
    return this._settings;
  }

  get state(): Readonly<EngineSoundState> {
    return this._state;
  }

  /** The ears, or null */
  get listener(): AudioListener | null {
    return this._listener;
  }

  /**
   * How loud the engines really are where the listener is, now, in decibels of
   * sound pressure. -Infinity when nothing is heard
   */
  get soundPressureDecibels(): number {
    return this._soundPressureDecibels;
  }

  /**
   * How long ago the sound heard now left the aircraft, in seconds, or -1 when
   * none has reached the listener
   */
  get delaySeconds(): number {
    return this._movement.delaySeconds;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...sound.settings, volume: 0.5 })`.
   * @param settings The settings
   */
  setSettings(settings: EngineSoundSettings) {
    const defaults = defaultEngineSoundSettings();
    const { volume, fullScaleDecibels, adaptation, timeScale, ...flight } =
      takeSettings(defaults, settings);

    this._settings = pickSettings(defaults, settings);
    this._look = takeSettings(defaultEngineSoundLook(), {
      volume,
      fullScaleDecibels,
      adaptation,
    });
    this.timeScale = timeScale;
    this._ownFlight.set(flight);
  }

  /**
   * Say which way the aircraft faces.
   * @param frame Which ways are forward and up, in its object's frame
   */
  setFrame(frame: EngineSoundFrame) {
    this._frame.setFromRotationMatrix(canonicalFrame(frame));
  }

  /**
   * Hear it from somewhere else, or not at all. The graph is built in the
   * listener's audio context.
   * @param listener three's `AudioListener`, or null
   */
  setListener(listener: AudioListener | null) {
    if (listener === this._listener) return;

    this.disconnect();
    this._listener = listener;

    if (listener) {
      const { context } = listener;

      this._output = context.createGain();
      this._output.gain.value = 0;
      this._output.connect(listener.getInput());
      context.addEventListener("statechange", this.readContext);

      for (const engine of this._engines) this.giveVoice(engine);
    }

    this.readContext();
  }

  /**
   * Add an engine.
   * @param nozzle Where its nozzle is, and what differs from its preset
   * @returns Its switch, its throttle, and how to take it off
   */
  addNozzle(nozzle: EngineSoundNozzleOptions): MountedNozzle {
    const engine = new MountedEngine(nozzle, this._placed++);

    this._engines.push(engine);
    this.giveVoice(engine);

    // It has run as it does now for as long as the aircraft has flown
    const { slot } = this._movement.path;

    engine.record(Math.max(slot, 0), this.values);
    engine.fill(engine.throttleAt(Math.max(slot, 0)));

    return {
      get on() {
        return engine.on;
      },
      set on(isOn: boolean) {
        engine.on = isOn;
      },
      get throttle() {
        return engine.throttle;
      },
      set throttle(throttle) {
        engine.throttle = throttle;
      },
      remove: () => {
        const at = this._engines.indexOf(engine);

        if (at < 0) return;

        this._engines.splice(at, 1);
        engine.voice?.dispose();
        engine.voice = null;
      },
    };
  }

  /**
   * Say whose sonic boom is heard, when it flies faster than sound.
   * @param boom The airframe: `{}` is a light fighter's. null is no boom
   */
  setBoom(boom: EngineSoundBoomOptions | null) {
    this._boom = boom && new MountedBoom(boom, this.values.loadFactor);
  }

  /**
   * Let it play. A browser allows it only from a click or a key press.
   * @returns Once it plays
   */
  async resume(): Promise<void> {
    await this._listener?.context.resume();
  }

  /**
   * Forget the path flown, for an aircraft put somewhere new: it is heard from
   * there as if it had always flown so.
   */
  reset() {
    this._movement.reset();
  }

  /**
   * Hear the engines as they are now. Call it once a frame, when the aircraft
   * and the camera are where they will be drawn.
   * @param deltaSeconds How long since the last call. 0, as in a pause, is
   *   silence
   * @hot
   */
  update(deltaSeconds: number) {
    const { _listener: listener, _output: output, object } = this;

    if (!listener || !output) return;

    // One part a frame, of one engine: the first of each takes the longest
    for (const { voice } of this._engines) {
      if (voice?.addPart() === true) break;
    }

    const elapsed = deltaSeconds * this.timeScale;

    if (object && elapsed > 0) hearEngines(this, object, listener, elapsed);
    else silence(this);

    const { gain } = output;
    const now = output.context.currentTime;

    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(this._look.volume, now, FADE_SECONDS / 4);
    gain.setTargetAtTime(0, now + HOLD_SECONDS, FADE_SECONDS);
  }

  /** Stop, and leave the audio graph. It cannot be used afterwards */
  dispose() {
    this.setListener(null);
    this._engines.length = 0;
  }

  /** What is flown: the flight's, or the settings'. @internal */
  get values(): Flight["values"] {
    return (this.flight ?? this._ownFlight).values;
  }

  protected giveVoice(engine: MountedEngine) {
    if (!this._output) return;

    engine.voice = new EngineVoice(
      this._output,
      engine.params.fanBlades,
      engine.place,
    );
  }

  protected disconnect() {
    this._listener?.context.removeEventListener(
      "statechange",
      this.readContext,
    );

    for (const engine of this._engines) {
      engine.voice?.dispose();
      engine.voice = null;
    }

    this._output?.disconnect();
    this._output = null;
  }

  protected readonly readContext = () => {
    const isPlaying = this._listener?.context.state === "running";

    if (isPlaying === this._state.isPlaying) return;

    this._state = { isPlaying };
    this._notify();
  };
}
