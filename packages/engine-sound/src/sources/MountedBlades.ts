import type { FlightValues } from "@aeronautic/core";
import { Object3D, Quaternion, Vector3 } from "three";
import {
  BLADE_HARMONICS,
  createBladeNoise,
  type BladeNoise,
  type BladeNoiseAir,
  type BladeNoiseDirection,
  type TurningBlades,
} from "../blades/bladeNoiseTypes";
import type { Movement } from "../Movement";
import { absorption } from "../noise/absorption";
import { BladeVoice } from "../voice/BladeVoice";
import { FlownValue, type FlownNumber } from "./FlownValue";
import {
  gainOf,
  MountedSource,
  powerOf,
  type SourcePlace,
} from "./MountedSource";

// A propeller or a rotor on the aircraft
// See docs/design/engine-sound.md, "Blades"

/** Under this nothing is heard as a tone, and speakers only waste their reach. */
const LOWEST_HERTZ = 20;

const scratchTurn = new Quaternion();
const scratchAxis = new Vector3();

/** How blades of one kind sound: `propellerNoise` or `rotorNoise`. */
type SoundOfBlades = (
  turning: TurningBlades,
  air: BladeNoiseAir,
  direction: BladeNoiseDirection,
  target: BladeNoise,
) => BladeNoise;

/** What a kind of blades is mounted with. @internal */
export type MountedBladesOptions = {
  at: SourcePlace;

  /** The way the thrust goes, in the frame `at` is in */
  axis: readonly [number, number, number];
  sound: SoundOfBlades;
  radiusMeters: number;
  blades: number;
  chordMeters: number;
  rotorSpeedRadiansPerSecond: FlownNumber;
  thrustNewtons: FlownNumber;
  shaftPowerWatts: FlownNumber;
};

/**
 * One propeller or rotor of an `EngineSound`.
 * @internal
 */
export class MountedBlades extends MountedSource {
  readonly rotorSpeed: FlownValue;
  readonly thrust: FlownValue;
  readonly shaftPower: FlownValue;
  readonly noise = createBladeNoise();
  voice: BladeVoice | null = null;

  protected readonly _sound: SoundOfBlades;
  protected readonly _givenAxis: Vector3;

  /** The way the thrust goes, in the aircraft's canonical frame */
  protected readonly _axis = new Vector3();
  protected readonly _turning: TurningBlades;
  protected readonly _direction = { axisCosine: 0, flightCosine: 0 };

  constructor(options: MountedBladesOptions, place: number) {
    super(options.at, place);

    const { radiusMeters, blades, chordMeters } = options;

    this._sound = options.sound;
    this._givenAxis = new Vector3().fromArray(options.axis).normalize();
    this.rotorSpeed = new FlownValue(options.rotorSpeedRadiansPerSecond);
    this.thrust = new FlownValue(options.thrustNewtons);
    this.shaftPower = new FlownValue(options.shaftPowerWatts);
    this._turning = {
      radiusMeters,
      blades,
      chordMeters,
      rotorSpeedRadiansPerSecond: 0,
      thrustNewtons: 0,
      shaftPowerWatts: 0,
    };
  }

  /** @hot */
  record(slot: number, values: Readonly<FlightValues>) {
    this.rotorSpeed.record(slot, values);
    this.thrust.record(slot, values);
    this.shaftPower.record(slot, values);
  }

  fillFrom(slot: number) {
    this.rotorSpeed.fillFrom(slot);
    this.thrust.fillFrom(slot);
    this.shaftPower.fillFrom(slot);
  }

  createVoice(output: AudioNode) {
    this.voice = new BladeVoice(output, this.place);
  }

  dropVoice() {
    this.voice?.dispose();
    this.voice = null;
  }

  /** @hot */
  override placeOn(object: Object3D, attitude: Quaternion) {
    super.placeOn(object, attitude);

    const { at } = this;
    const { matrixWorld } = at instanceof Object3D ? at : object;

    this._axis
      .copy(this._givenAxis)
      .transformDirection(matrixWorld)
      .applyQuaternion(scratchTurn.copy(attitude).invert());
  }

  /** @hot */
  listen(movement: Movement, values: Readonly<FlightValues>): number {
    const { _turning: turning, _direction: direction, noise, heard } = this;
    const { attitude, velocity, slot } = movement.source;
    const meters = this.hearFrom(movement, values, 0, turning.radiusMeters);
    const speed = velocity.length();

    turning.rotorSpeedRadiansPerSecond = Math.abs(this.rotorSpeed.at(slot));
    turning.thrustNewtons = this.thrust.at(slot);
    turning.shaftPowerWatts = Math.max(this.shaftPower.at(slot), 0);

    scratchAxis.copy(this._axis).applyQuaternion(attitude);
    direction.axisCosine = Math.min(
      Math.max(-heard.dot(scratchAxis) / meters, -1),
      1,
    );
    direction.flightCosine =
      speed > 0 ? -heard.dot(velocity) / (meters * speed) : 0;
    this._sound(turning, values, direction, noise);

    const { harmonicDecibels: harmonics, passingHertz } = noise;
    const passing = passingHertz * this.doppler;
    let power = powerOf(
      noise.rushDecibels -
        this.spreadDecibels -
        absorption(values, noise.rushHertz) * meters,
    );

    for (let index = 0; index < BLADE_HARMONICS; index++) {
      const share = (((index + 1) * passing) / LOWEST_HERTZ) ** 4;

      harmonics[index] += 10 * Math.log10(share / (1 + share));
      power += powerOf(harmonics[index] - this.spreadDecibels);
    }

    return power;
  }

  /** @hot */
  play(playedDecibels: number) {
    const { voice, noise } = this;
    const moved = playedDecibels - this.spreadDecibels;

    if (!voice) return;

    voice.play(
      "rush",
      gainOf(noise.rushDecibels + moved),
      noise.rushHertz * this.doppler,
    );
    voice.turn(noise.passingHertz * this.doppler);

    for (let index = 0; index < BLADE_HARMONICS; index++) {
      voice.playHarmonic(index, gainOf(noise.harmonicDecibels[index] + moved));
    }
  }
}
