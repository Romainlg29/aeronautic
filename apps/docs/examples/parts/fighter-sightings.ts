import { type FlightValues } from "@aeronautic/core";
import {
  type InfraredLook,
  type InfraredSource,
  infraredDetectionRangeMeters,
  infraredHeat,
  type RadarLook,
  radarDetectionRangeMeters,
  visualDetectionRangeMeters,
  visualLight,
  type VisualLook,
  type VisualSource,
} from "@aeronautic/signatures";
import type { Vector3Like } from "three";
import type { FighterSignatures } from "../shared/fighter-signatures";
import { DAYLIGHTS } from "./daylight";
import type { SignatureSettings } from "./signature-controls";

const METERS_PER_KILOMETER = 1000;

/** The radar finds a target of 1 m² at 20 km. */
const RADAR = { meters: 20_000, squareMeters: 1 };

/** The seeker finds a source of 100 W/sr at 5 km. */
const SEEKER = { meters: 5000, wattsPerSteradian: 100 };

/** Someone who looks straight at it, on a day with 40 km of visibility. */
const EYE = { visibilityMeters: 40_000 };

/** The fighter as a radar, an infrared seeker and the eye see it. */
export class FighterSightings {
  readonly radarLook: RadarLook = { squareMeters: 0, fluctuation: 0 };
  readonly infraredLook: InfraredLook = {
    wattsPerSteradian: 0,
    skinWattsPerSteradian: 0,
    engineWattsPerSteradian: 0,
    plumeWattsPerSteradian: 0,
  };

  readonly visualLook: VisualLook = {
    squareMeters: 0,
    candelas: 0,
    backgroundNits: 0,
  };

  protected readonly signatures: FighterSignatures;
  protected readonly radarState: number;
  protected readonly radarBand: number;
  protected readonly source: InfraredSource;
  protected readonly visualSource: VisualSource;
  protected readonly skyNits: number;
  protected readonly groundNits: number;

  constructor(
    signatures: FighterSignatures,
    { state, seeker, daylight }: SignatureSettings,
    flight: Readonly<FlightValues>,
  ) {
    const { radar, infrared, visual } = signatures;
    const { surroundings } = DAYLIGHTS[daylight];

    this.signatures = signatures;
    this.radarState = radar.state(state);
    this.radarBand = radar.band("X");
    this.source = {
      state: infrared.state(state),
      band: infrared.band(seeker),
      heat: infraredHeat(flight),
    };
    this.visualSource = {
      state: visual.state(state),
      light: visualLight(surroundings),
    };
    this.skyNits = surroundings.skyNits;
    this.groundNits = surroundings.groundNits;
  }

  /**
   * As hot as the flight makes it now. Once a frame, whoever looks.
   * @hot
   */
  heat(flight: Readonly<FlightValues>) {
    infraredHeat(flight, undefined, this.source.heat);
  }

  /**
   * Looks at it from one side.
   * @param toward The way to who looks, in the aircraft's own frame
   * @hot
   */
  look(toward: Vector3Like) {
    const { radar, infrared, visual } = this.signatures;
    const { light } = this.visualSource;

    radar.look(this.radarState, this.radarBand, toward, this.radarLook);
    infrared.look(this.source, toward, this.infraredLook);

    // From above, the ground is behind it
    light.backgroundNits = toward.y > 0 ? this.groundNits : this.skyNits;
    visual.look(this.visualSource, toward, this.visualLook);
  }

  /** How far away the radar finds it from the side last looked from. */
  get radarKilometers(): number {
    return (
      radarDetectionRangeMeters(
        this.radarLook,
        RADAR.meters,
        RADAR.squareMeters,
      ) / METERS_PER_KILOMETER
    );
  }

  /** How far away the seeker does. */
  get infraredKilometers(): number {
    return (
      infraredDetectionRangeMeters(
        this.infraredLook.wattsPerSteradian,
        SEEKER.meters,
        SEEKER.wattsPerSteradian,
      ) / METERS_PER_KILOMETER
    );
  }

  /** How far away the eye does. */
  get visualKilometers(): number {
    return (
      visualDetectionRangeMeters(this.visualLook, EYE) / METERS_PER_KILOMETER
    );
  }
}
