import type { PilotInput } from "@aeronautic/flight-model";
import { Euler, MathUtils, type Object3D } from "three";

/** Over hard, one wingtip a metre or so off the water. */
const BANK_RADIANS = 1.2;
const HEIGHT_METERS = 7;

/** What the whole stick pulls over level flight, about, in g. */
const STICK_LOAD = 6.7;

/** Sinking this fast it levels its wings, metres per second. */
const SINKING = 8;

/** Further than this the stick is the pilot's. */
const TOUCHED = 0.02;

/**
 * Flies the low pass until the pilot takes the stick: a turn held just over the
 * sea.
 */
export class LowPass {
  protected readonly angles = new Euler(0, 0, 0, "YXZ");
  protected readonly input: Partial<PilotInput> = {};
  protected hasPilot = true;
  protected lastHeight = Number.NaN;
  protected climb = 0;
  protected lastBank = 0;

  /** Hands it the stick, or takes it off it. */
  engage(isEngaged: boolean) {
    this.hasPilot = !isEngaged;
    this.lastHeight = Number.NaN;
    this.climb = 0;
    this.lastBank = 0;
  }

  /**
   * What the controls are to be.
   * @param pilot What the pilot does: any of it, and it is theirs for good
   * @param body Where it flies, +Y up and -Z ahead
   * @param heightMeters How high over the sea
   * @param deltaSeconds The frame's
   * @hot
   */
  fly(
    pilot: Partial<PilotInput>,
    body: Object3D,
    heightMeters: number,
    deltaSeconds: number,
  ): Partial<PilotInput> {
    if (
      Math.abs(pilot.pitch ?? 0) > TOUCHED ||
      Math.abs(pilot.roll ?? 0) > TOUCHED
    ) {
      this.hasPilot = true;
    }

    if (this.hasPilot || !(deltaSeconds > 0)) return pilot;

    // Right wing down is a turn about -Z
    const bank = -this.angles.setFromQuaternion(body.quaternion).z;
    const isFirst = Number.isNaN(this.lastHeight);
    const climbed = isFirst
      ? 0
      : (heightMeters - this.lastHeight) / deltaSeconds;
    const rolling = isFirst ? 0 : (bank - this.lastBank) / deltaSeconds;

    this.climb += (climbed - this.climb) * Math.min(12 * deltaSeconds, 1);
    this.lastHeight = heightMeters;
    this.lastBank = bank;

    const load =
      (1 + 0.045 * (HEIGHT_METERS - heightMeters) - 0.14 * this.climb) /
      Math.max(Math.cos(bank), 0.3);

    // It rolls no further over while it sinks: the pull is behind the roll
    const wantedBank =
      BANK_RADIANS * MathUtils.clamp(1 + this.climb / SINKING, 0, 1);

    this.input.throttle = pilot.throttle;
    this.input.yaw = pilot.yaw;
    this.input.pitch = MathUtils.clamp((load - 1) / STICK_LOAD, -0.2, 0.7);
    this.input.roll = MathUtils.clamp(
      0.5 * (wantedBank - bank) - 0.12 * rolling,
      -0.3,
      0.3,
    );

    return this.input;
  }
}
