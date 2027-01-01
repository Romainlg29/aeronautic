import {
  canonicalFrame,
  Flight,
  pickSettings,
  StatefulEffect,
  takeSettings,
} from "@aeronautic/core";
import { Quaternion, type AudioListener, type Object3D } from "three";
import type {
  EngineSoundAirflowOptions,
  MountedWind,
} from "./airflow/airflowOptions";
import { controlAirflow, createAirflow } from "./airflow/mountAirflow";
import type {
  EngineSoundPropellerOptions,
  EngineSoundRotorOptions,
  MountedPropeller,
  MountedRotor,
} from "./blades/bladeOptions";
import {
  controlPropeller,
  controlRotor,
  createPropeller,
  createRotor,
} from "./blades/mountBlades";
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
import { MountedEngine } from "./sources/MountedEngine";
import type { MountedSource } from "./sources/MountedSource";

// After this long without a frame it fades, as a hidden tab draws none
const HOLD_SECONDS = 0.4;
const FADE_SECONDS = 0.1;

/**
 * One aircraft's engines, heard: the roar and the crackle of the jet, its
 * shocks, the fan's whine and buzz-saw. Its propellers, or a helicopter's
 * rotors. And its airframe: the wind on it, and its sonic boom.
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

  /** The engines, the propellers, the rotors and the wind. @internal */
  readonly _sources: MountedSource[] = [];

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

    for (const propeller of options.propellers ?? []) {
      this.addPropeller(propeller);
    }

    for (const rotor of options.rotors ?? []) this.addRotor(rotor);

    if (options.airflow) this.addAirflow(options.airflow);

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

      for (const source of this._sources) {
        source.createVoice(this._output);
      }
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
    const remove = this.mount(engine);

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
      remove,
    };
  }

  /**
   * Add a propeller. The engine that turns it is not heard.
   * @param propeller Where its hub is, and what differs from a light
   *   aircraft's
   * @returns What it does, to change, and how to take it off
   */
  addPropeller(propeller: EngineSoundPropellerOptions): MountedPropeller {
    const blades = createPropeller(propeller, this._placed++);

    return controlPropeller(blades, this.mount(blades));
  }

  /**
   * Add one of a helicopter's rotors.
   * @param rotor Where its hub is, and what differs from a UH-60's main rotor
   * @returns What it does, to change, and how to take it off
   */
  addRotor(rotor: EngineSoundRotorOptions): MountedRotor {
    const created = createRotor(rotor, this._placed++);

    return controlRotor(created, this.mount(created.blades));
  }

  /**
   * Add the noise the wind makes on the airframe: its wing, its flaps, its gear
   * and its open bays.
   * @param airflow What it makes noise on, and how much of that is out:
   *   `{}` is a light fighter's
   * @returns How much is out, to change, and how to take it off
   */
  addAirflow(airflow: EngineSoundAirflowOptions): MountedWind {
    const created = createAirflow(airflow, this._placed++);

    return controlAirflow(created, this.mount(created.airflow));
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

    // One part a frame, of one source: the first of each takes the longest
    for (const { voice } of this._sources) {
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
    this._sources.length = 0;
  }

  /** What is flown: the flight's, or the settings'. @internal */
  get values(): Flight["values"] {
    return (this.flight ?? this._ownFlight).values;
  }

  /** Add a source, and say how to take it off. */
  protected mount(source: MountedSource): () => void {
    this._sources.push(source);
    if (this._output) source.createVoice(this._output);

    // It has run as it does now for as long as the aircraft has flown
    const slot = Math.max(this._movement.path.slot, 0);

    source.record(slot, this.values);
    source.fillFrom(slot);

    return () => {
      const at = this._sources.indexOf(source);

      if (at < 0) return;

      this._sources.splice(at, 1);
      source.dropVoice();
    };
  }

  protected disconnect() {
    this._listener?.context.removeEventListener(
      "statechange",
      this.readContext,
    );

    for (const source of this._sources) source.dropVoice();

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
