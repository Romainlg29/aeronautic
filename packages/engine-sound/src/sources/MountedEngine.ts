import type { FlightValues } from "@aeronautic/core";
import { Vector3 } from "three";
import { resolveEngineSound, type EngineSoundParams } from "../engine";
import type {
  EngineSoundNozzleOptions,
  EngineThrottle,
} from "../engineSoundOptions";
import { createEngineRun, runEngine } from "../exhaust";
import type { Movement } from "../Movement";
import { absorption } from "../noise/absorption";
import { createFanNoise, fanNoise } from "../noise/fanNoise";
import { createJetNoise, jetNoise } from "../noise/jetNoise";
import { PATH_SAMPLES } from "../path/SoundPath";
import { EngineVoice, type VoicePart } from "../voice/EngineVoice";
import { gainOf, MountedSource, powerOf } from "./MountedSource";

/** What a shut-down engine's throttle is kept as. */
const SHUT_DOWN = -1;

/** Most of the roar is made this many diameters aft of the nozzle. */
const SOURCE_DIAMETERS = 5;

const scratchAhead = new Vector3();

const flightThrottle = (values: Readonly<FlightValues>) => values.throttle;

/**
 * One engine of an `EngineSound`, with all it needs to be worked out in a
 * frame.
 * @internal
 */
export class MountedEngine extends MountedSource {
  readonly params: EngineSoundParams;

  on: boolean;
  throttle: EngineThrottle;
  voice: EngineVoice | null = null;

  readonly run = createEngineRun();
  readonly jet = createJetNoise();
  readonly fan = createFanNoise();

  /** The throttle at each of the path's samples */
  protected readonly _throttles = new Float32Array(PATH_SAMPLES);

  constructor(options: EngineSoundNozzleOptions, place: number) {
    super(options.at, place);
    this.params = resolveEngineSound(options, options.preset);
    this.on = options.on ?? true;
    this.throttle = options.throttle ?? flightThrottle;
  }

  /** @hot */
  record(slot: number, values: Readonly<FlightValues>) {
    const { throttle } = this;
    const asked = typeof throttle === "number" ? throttle : throttle(values);

    this._throttles[slot] = this.on ? Math.max(asked, 0) : SHUT_DOWN;
  }

  fillFrom(slot: number) {
    this._throttles.fill(this._throttles[slot]);
  }

  createVoice(output: AudioNode) {
    this.voice = new EngineVoice(output, this.params.fanBlades, this.place);
  }

  dropVoice() {
    this.voice?.dispose();
    this.voice = null;
  }

  /** @hot */
  listen(movement: Movement, values: Readonly<FlightValues>): number {
    const { params, run, jet, fan, heard } = this;
    const { attitude, slot } = movement.source;
    const nearest = 2 * params.nozzleRadiusMeters;

    runEngine(params, this._throttles[slot], values, run);

    const meters = this.hearFrom(
      movement,
      values,
      SOURCE_DIAMETERS * nearest,
      nearest,
    );

    scratchAhead.set(-1, 0, 0).applyQuaternion(attitude);

    const cosine = Math.min(Math.max(-heard.dot(scratchAhead) / meters, -1), 1);

    jetNoise(run, values, cosine, jet);
    fanNoise(run, (Math.acos(cosine) * 180) / Math.PI, fan);

    const kept = -this.spreadDecibels;

    return (
      powerOf(
        jet.mixingDecibels +
          kept -
          absorption(values, jet.mixingHertz) * meters,
      ) +
      powerOf(
        jet.shockDecibels + kept - absorption(values, jet.shockHertz) * meters,
      ) +
      powerOf(
        fan.hissDecibels + kept - absorption(values, fan.hissHertz) * meters,
      ) +
      powerOf(
        fan.toneDecibels + kept - absorption(values, fan.bladeHertz) * meters,
      ) +
      powerOf(
        fan.buzzDecibels +
          kept -
          absorption(values, fan.bladeHertz / 4) * meters,
      )
    );
  }

  /** @hot */
  play(playedDecibels: number) {
    const { jet, fan, run, params } = this;
    const moved = playedDecibels - this.spreadDecibels;
    const roar = gainOf(jet.mixingDecibels + moved);
    const large = roar * Math.sqrt(jet.largeShare);

    this.playPart(
      "fine",
      roar * Math.sqrt(1 - jet.largeShare),
      jet.mixingHertz,
    );
    this.playPart(
      "large",
      large * Math.sqrt(1 - jet.crackleShare),
      jet.mixingHertz,
    );
    this.playPart(
      "crackle",
      large * Math.sqrt(jet.crackleShare),
      jet.mixingHertz,
    );
    this.playPart("shock", gainOf(jet.shockDecibels + moved), jet.shockHertz);

    if (params.fanBlades === 0) return;

    this.playPart("hiss", gainOf(fan.hissDecibels + moved), fan.hissHertz);
    this.playPart("whine", gainOf(fan.toneDecibels + moved), run.bladeHertz);
    this.playPart(
      "buzz",
      gainOf(fan.buzzDecibels + moved),
      run.bladeHertz / params.fanBlades,
    );
  }

  /** @hot */
  protected playPart(part: VoicePart, gain: number, hertz: number) {
    this.voice?.play(
      part,
      Number.isFinite(gain) ? gain : 0,
      hertz * this.doppler,
    );
  }
}
