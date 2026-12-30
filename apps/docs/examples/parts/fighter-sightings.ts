import { type FlightValues } from "@aeronautic/core";
import {
  type InfraredLook,
  type InfraredSource,
  infraredDetectionRangeMeters,
  infraredHeat,
  type RadarLook,
  radarDetectionRangeMeters,
} from "@aeronautic/signatures";
import type { Vector3Like } from "three";
import type { FighterSignatures } from "../shared/fighter-signatures";

const METERS_PER_KILOMETER = 1000;

/** The radar finds a target of 1 m² at 20 km. */
const RADAR = { meters: 20_000, squareMeters: 1 };

/** The seeker finds a source of 100 W/sr at 5 km. */
const SEEKER = { meters: 5000, wattsPerSteradian: 100 };

/** The fighter as one radar and one infrared seeker see it, from any side. */
export class FighterSightings {
  readonly radarLook: RadarLook = { squareMeters: 0, fluctuation: 0 };
  readonly infraredLook: InfraredLook = {
    wattsPerSteradian: 0,
    skinWattsPerSteradian: 0,
    engineWattsPerSteradian: 0,
    plumeWattsPerSteradian: 0,
  };

  protected readonly signatures: FighterSignatures;
  protected readonly radarState: number;
  protected readonly radarBand: number;
  protected readonly source: InfraredSource;

  constructor(
    signatures: FighterSignatures,
    state: string,
    infraredBand: string,
    flight: Readonly<FlightValues>,
  ) {
    const { radar, infrared } = signatures;

    this.signatures = signatures;
    this.radarState = radar.state(state);
    this.radarBand = radar.band("X");
    this.source = {
      state: infrared.state(state),
      band: infrared.band(infraredBand),
      heat: infraredHeat(flight),
    };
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
    const { radar, infrared } = this.signatures;

    radar.look(this.radarState, this.radarBand, toward, this.radarLook);
    infrared.look(this.source, toward, this.infraredLook);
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
}
