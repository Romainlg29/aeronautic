import type { FlightValues } from "@aeronautic/core";
import { Quaternion, Vector3 } from "three";
import {
  airflowNoise,
  createAirflowNoise,
  type AirflowDirection,
} from "../airflow/airflowNoise";
import type { ResolvedAirflow } from "../airflow/airflowOptions";
import {
  AIRFLOW_VOICES,
  airflowSources,
  type AirflowSource,
} from "../airflow/airflowSources";
import type { Movement } from "../Movement";
import { absorption } from "../noise/absorption";
import { AirflowVoice } from "../voice/AirflowVoice";
import { FlownValue } from "./FlownValue";
import { MountedSource } from "./MountedSource";

// The wind on an airframe, as one source of an aircraft
// See docs/design/engine-sound.md, "The wind on the airframe"

/** Under this nothing is heard as a sound, and speakers only waste their reach */
const LOWEST_HERTZ = 20;

/** The howl's strongest tone, over what its tones are multiples of. */
const HOWL_TONE = 7;

const HOWL = AIRFLOW_VOICES.indexOf("howl");

const scratchWay = new Vector3();
const scratchTurn = new Quaternion();

/**
 * What is left of a noise that peaks low.
 * @hot
 */
const heardShare = (voice: number, hertz: number): number => {
  const pitch = ((voice === HOWL ? HOWL_TONE : 1) * hertz) / LOWEST_HERTZ;
  // A noise reaches well over its peak, and a tone does not
  const power = voice === HOWL ? pitch ** 4 : pitch * pitch;

  return power / (1 + power);
};

/**
 * The wind on the airframe of an `EngineSound`.
 * @internal
 */
export class MountedAirflow extends MountedSource {
  readonly noise = createAirflowNoise();
  voice: AirflowVoice | null = null;

  /** What the wind sounds on, and how much of it is out or open */
  protected readonly _sources: readonly AirflowSource[];

  /** How much of what each name comes with is out: the gear, the flaps, a bay */
  protected readonly _amounts = new Map<string, FlownValue>();

  /** The same in a list, which a frame reads without an iterator */
  protected readonly _recorded: readonly FlownValue[];

  /** And for each of the sources */
  protected readonly _flown: readonly (FlownValue | undefined)[];

  /** It is never heard from nearer than it is large */
  protected readonly _nearestMeters: number;

  protected readonly _direction: AirflowDirection = {
    aheadCosine: 0,
    upCosine: 0,
    sideCosine: 0,
  };
  protected readonly _air = {
    airspeedMetersPerSecond: 0,
    densityKilogramsPerCubicMeter: 0,
    soundMetersPerSecond: 0,
    temperatureKelvin: 0,
  };

  constructor(options: ResolvedAirflow, place: number) {
    super(options.at, place);
    this._sources = airflowSources(options.shape, options.isClean);
    this._nearestMeters = Math.max(
      1,
      ...options.shape.map((part) =>
        part.kind === "surface" ? Math.sqrt(part.areaSquareMeters) / 2 : 0,
      ),
    );

    for (const { with: name } of this._sources) {
      if (name !== "") this._amounts.set(name, new FlownValue(0));
    }

    this._recorded = [...this._amounts.values()];
    this._flown = this._sources.map((source) => this._amounts.get(source.with));
  }

  /** What says how much of something is out, or undefined if it has none */
  amountOf(name: string): FlownValue | undefined {
    return this._amounts.get(name);
  }

  /** What else than the gear and the flaps comes and goes */
  get openings(): string[] {
    return [...this._amounts.keys()].filter(
      (name) => name !== "gear" && name !== "flaps",
    );
  }

  /** @hot */
  record(slot: number, values: Readonly<FlightValues>) {
    for (const amount of this._recorded) amount.record(slot, values);
  }

  fillFrom(slot: number) {
    for (const amount of this._recorded) amount.fillFrom(slot);
  }

  createVoice(output: AudioNode) {
    this.voice = new AirflowVoice(output, this.place);
  }

  dropVoice() {
    this.voice?.dispose();
    this.voice = null;
  }

  /** @hot */
  listen(movement: Movement, values: Readonly<FlightValues>): number {
    const { _sources: sources, _flown: flown, _air: air, noise } = this;
    const { attitude, velocity, slot } = movement.source;
    const meters = this.hearFrom(movement, values, 0, this._nearestMeters);

    for (let index = 0; index < sources.length; index++) {
      const amount = flown[index];

      if (amount) {
        sources[index].amount = Math.min(Math.max(amount.at(slot), 0), 1);
      }
    }

    air.airspeedMetersPerSecond = velocity.length();
    air.densityKilogramsPerCubicMeter = values.densityKilogramsPerCubicMeter;
    air.soundMetersPerSecond = values.soundMetersPerSecond;
    air.temperatureKelvin = values.temperatureKelvin;
    this.faceListener(attitude);
    airflowNoise(sources, air, this._direction, noise);

    const { powers, hertz } = noise;
    const spread = 1 / (meters * meters);
    let power = 0;

    for (let voice = 0; voice < powers.length; voice++) {
      if (!(powers[voice] > 0)) continue;

      hertz[voice] *= this.doppler;
      powers[voice] *= spread * heardShare(voice, hertz[voice]);

      // Fainter than the threshold of hearing: what the air takes is nothing
      if (powers[voice] > 1) {
        const lost = absorption(values, hertz[voice]) * meters;

        power += powers[voice] * 10 ** (-lost / 10);
      }
    }

    return power;
  }

  /** @hot */
  play(playedDecibels: number) {
    const { voice, noise } = this;
    const gain = 10 ** (playedDecibels / 20);

    if (!voice) return;

    for (let index = 0; index < AIRFLOW_VOICES.length; index++) {
      voice.play(
        AIRFLOW_VOICES[index],
        gain * Math.sqrt(noise.powers[index]),
        noise.hertz[index],
      );
    }
  }

  /** See which way the listener is, from the aircraft's own axes. @hot */
  protected faceListener(attitude: Quaternion) {
    const { _direction: direction } = this;

    // The canonical frame's x runs aft, and its y up
    scratchWay
      .copy(this.heard)
      .normalize()
      .applyQuaternion(scratchTurn.copy(attitude).invert());
    direction.aheadCosine = scratchWay.x;
    direction.upCosine = -scratchWay.y;
    direction.sideCosine = -scratchWay.z;
  }
}
