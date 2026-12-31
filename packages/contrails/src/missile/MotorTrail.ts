import {
  fitPuffsPerWidth,
  puffLevels,
  takeSettings,
  type MoistAir,
  type PuffLevel,
} from "@aeronautic/core";
import type { Object3D } from "three";
import { MotorPath } from "./MotorPath";
import {
  defaultMissileMotorSettings,
  resolvePropellant,
  type MissileMotorSettings,
  type MissilePropellant,
} from "./propellants";
import { SmokeIce } from "./SmokeIce";
import { missileSmokeSigma, type SmokeSpread } from "./smokeWidth";

/**
 * How fast a missile flies while it burns, about Mach 2: how far apart its
 * puffs are left, so that they stay where they are as it speeds up
 */
const TYPICAL_SPEED_METERS_PER_SECOND = 700;

/** The most times fewer puffs old smoke is drawn with */
const MOST_THINNING = 4;

/**
 * The air a motor's smoke is worked out in.
 * @internal
 */
export type SmokeDay = {
  air: MoistAir;
  turbulenceSquareMetersPerCubicSecond: number;
  smokeSeconds: number;

  /** The most puffs a trail */
  puffs: number;

  /** The age from which its puffs thin out */
  thinningAfterSeconds: number;
};

/**
 * One missile's motor and the smoke it leaves, from `MissileSmoke`'s
 * `addMotor`: lit when added, and its smoke in the air after it is out.
 * @example
 * ```tsx
 * import { MissileSmoke, type MotorTrail } from "@aeronautic/contrails";
 * import type { Object3D } from "three";
 *
 * export const launch = (smoke: MissileSmoke, nozzle: Object3D): MotorTrail =>
 *   smoke.addMotor(nozzle, { propellant: "reducedSmoke", burnSeconds: 4 });
 * ```
 */
export class MotorTrail {
  /** Where the smoke leaves: the nozzle's exit, read while it burns */
  readonly nozzle: Object3D;

  /** @internal */
  readonly _path = new MotorPath();
  /** @internal */
  readonly _ice = new SmokeIce();
  /** @internal */
  _motor: Required<MissileMotorSettings>;
  /** @internal */
  _propellant: MissilePropellant;
  /** @internal */
  _levels: PuffLevel[] = [];
  /** @internal */
  _isStale = true;

  /** Added to its puffs' names, so no two trails billow alike. @internal */
  readonly _nameOffset: number;

  // On the smoke's clock: NaN until its first frame, Infinity while it burns
  /** @internal */
  _litSeconds = Number.NaN;
  /** @internal */
  _outSeconds = Infinity;

  protected _settings: MissileMotorSettings;

  /**
   * Use `MissileSmoke`'s `addMotor`.
   * @param nozzle Where the smoke leaves
   * @param settings The motor
   * @param nameOffset Added to its puffs' names
   * @internal
   */
  constructor(
    nozzle: Object3D,
    settings: MissileMotorSettings,
    nameOffset: number,
  ) {
    this.nozzle = nozzle;
    this._nameOffset = nameOffset;
    this._settings = settings;
    this._motor = takeSettings(defaultMissileMotorSettings(), settings);
    this._propellant = resolvePropellant(this._motor.propellant);
  }

  /** Whether it still burns */
  get burning(): boolean {
    return this._outSeconds === Infinity;
  }

  /**
   * Whether its exhaust's water condenses in this air, so that it trails white
   * whatever it burns. Known from its first frame
   */
  get condenses(): boolean {
    return this._ice.condenses;
  }

  /** The settings as given, to `addMotor` or `setSettings` */
  get settings(): Readonly<MissileMotorSettings> {
    return this._settings;
  }

  /**
   * Change the motor as it burns. It replaces every setting: one left out goes
   * back to its default. The smoke in the air takes the new propellant's
   * optics, and keeps what was burnt to lay it.
   * @param settings The settings
   */
  setSettings(settings: MissileMotorSettings) {
    this._settings = settings;
    this._motor = takeSettings(defaultMissileMotorSettings(), settings);
    this._propellant = resolvePropellant(this._motor.propellant);
    this._isStale = true;
  }

  /**
   * Put it out: when the missile hits, or is taken out of the scene. The smoke
   * it left stays, and fades as it would. The nozzle is not read again.
   */
  cut() {
    if (!this.burning) return;

    this._outSeconds = this._path.lastSeconds;
  }

  /** What it burns a second, kilograms. @internal */
  get _kilogramsPerSecond(): number {
    const { propellantKilograms, burnSeconds } = this._motor;

    return Math.max(propellantKilograms, 0) / Math.max(burnSeconds, 1e-3);
  }

  /** Its width as it leaves the nozzle, for a Gaussian as big. @internal */
  get _nozzleSigmaMeters(): number {
    return Math.max(this._motor.nozzleDiameterMeters, 1e-3) / Math.sqrt(8);
  }

  /**
   * Work out what of its water condenses, and the grids its puffs are left on.
   * @param day The air it burns in
   * @internal
   */
  _refresh(day: SmokeDay) {
    const { air, smokeSeconds } = day;
    const { thrustNewtons, burnSeconds } = this._motor;
    const { heatJoulesPerKilogram } = this._propellant;
    const speed = TYPICAL_SPEED_METERS_PER_SECOND;
    const heatWatts = this._kilogramsPerSecond * heatJoulesPerKilogram;
    const efficiency = (thrustNewtons * speed) / Math.max(heatWatts, 1e-9);
    const spread: SmokeSpread = {
      nozzleSigmaMeters: this._nozzleSigmaMeters,
      pushCubicMetersPerSecond:
        thrustNewtons / speed / air.densityKilogramsPerCubicMeter,
      turbulenceSquareMetersPerCubicSecond:
        day.turbulenceSquareMetersPerCubicSecond,
    };
    const after = Math.max(day.thinningAfterSeconds, 0.1);

    // Old smoke is wide and faint: its grids are laid as if wider still
    const spacingSigmaAt = (ageSeconds: number) =>
      missileSmokeSigma(ageSeconds, spread) *
      Math.min(Math.max(ageSeconds / after, 1), MOST_THINNING);
    const trail = { startSeconds: 0, speedMetersPerSecond: speed };

    this._isStale = false;
    this._ice.fill(this._propellant, Math.min(efficiency, 0.9), air);

    // The most puffs are in the air as it burns out, the trail at its thinnest
    const perWidth = fitPuffsPerWidth(
      spacingSigmaAt,
      { ...trail, oldestSeconds: Math.min(burnSeconds, smokeSeconds) },
      day.puffs,
    );

    this._levels = puffLevels(
      spacingSigmaAt,
      { ...trail, oldestSeconds: smokeSeconds },
      perWidth,
    );
  }
}
