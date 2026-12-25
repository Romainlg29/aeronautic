import {
  canonicalFrame,
  Flight,
  pickSettings,
  StatefulEffect,
  takeSettings,
} from "@aeronautic/core";
import {
  type BufferGeometry,
  Group,
  Matrix4,
  Mesh,
  type PerspectiveCamera,
  Vector3,
} from "three";
import type { MeshBasicNodeMaterial } from "three/webgpu";
import { drawHud, type Renderer, writeSettings } from "./drawHud";
import {
  defaultHudSettings,
  type HudOptions,
  type HudOrientation,
  type HudSettings,
  type HudState,
} from "./hudOptions";
import { HudPen } from "./HudPen";
import { HudSituation } from "./HudSituation";
import {
  createStrokeGeometry,
  createStrokeMaterial,
  createStrokeUniforms,
} from "./nodes/strokeMaterial";
import { shownSymbols, type SymbolEntry } from "./shownSymbols";
import { defaultHudSymbols } from "./symbols/defaultSymbols";
import type { HudSymbol, MountedSymbol } from "./symbols/symbolTypes";

/** After what is transparent in the cockpit: the canopy is behind the glass */
const RENDER_ORDER = 3;

/**
 * A cockpit's head-up display: symbols written in light on a glass before the
 * pilot, at infinity, so they lie on the world however the head moves.
 *
 * Put `hud.group` where the pilot's eye is, in the aircraft, and the camera
 * there too. The attitude is read from how the group is turned, the rest from
 * the flight. It needs three's `WebGPURenderer` (either backend).
 * @example
 * ```tsx
 * import { Flight } from "@aeronautic/core";
 * import { Hud } from "@aeronautic/hud";
 * import { Group } from "three";
 *
 * const jet = new Group();
 * const flight = new Flight({ airspeedMetersPerSecond: 220 });
 * const hud = new Hud({ flight });
 *
 * hud.group.position.set(0, 1, -3.74);
 * jet.add(hud.group);
 * ```
 */
export class Hud extends StatefulEffect<HudState> {
  /** Goes in the aircraft, at the pilot's eye */
  readonly group = new Group();

  /**
   * The strokes. In `group`, or where you put it when there is a `backdrop`:
   * the volume pass's scene
   */
  readonly mesh: Mesh<BufferGeometry, MeshBasicNodeMaterial>;

  /** The flight it shows. null shows only the attitude */
  flight: Flight | null;

  protected _settings!: HudSettings;
  protected _state: HudState = { peakLoadFactor: 1 };

  /** @internal */
  _resolved!: Required<HudSettings>;

  /** @internal */
  readonly _pen = new HudPen();
  /** @internal */
  readonly _situation = new HudSituation();
  /** @internal */
  readonly _symbols: SymbolEntry[] = [];

  /** Those of them no other takes the place of. @internal */
  _shown: readonly SymbolEntry[] = [];

  /** Its colour, for the symbols that have none of their own. @internal */
  _rgb: readonly [number, number, number] = [1, 1, 1];

  /** @internal */
  readonly _uniforms = createStrokeUniforms();

  /** From the HUD's axes, right, up and aft, to the group's. @internal */
  readonly _frame = new Matrix4();

  /** Read when there is no flight. @internal */
  readonly _still = new Flight();

  /** @internal */
  _frameNumber = -1;

  constructor(options: HudOptions = {}) {
    super();
    this.flight = options.flight ?? null;
    this.group.name = "Hud";

    this.mesh = new Mesh(
      createStrokeGeometry(this._pen._strokes, this._pen._inks),
      createStrokeMaterial(this._uniforms, options.backdrop),
    );
    this.mesh.name = "HudStrokes";
    this.mesh.userData.hud = this;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = RENDER_ORDER;
    this.mesh.onBeforeRender = (renderer, _scene, camera) =>
      drawHud(
        this,
        renderer as unknown as Renderer,
        camera as PerspectiveCamera,
      );

    if (!options.backdrop) this.group.add(this.mesh);

    this.setSettings(pickSettings(defaultHudSettings(), options));
    this.setFrame(options.frame ?? {});

    for (const symbol of options.symbols ?? defaultHudSymbols()) {
      this.addSymbol(symbol);
    }
  }

  /** The settings as given, to the constructor or `setSettings` */
  get settings(): Readonly<HudSettings> {
    return this._settings;
  }

  get state(): Readonly<HudState> {
    return this._state;
  }

  /**
   * Change the settings. It replaces them all: one left out goes back to its
   * default. To change one, spread the others:
   * `setSettings({ ...hud.settings, units: "metric" })`.
   * @param settings The settings
   */
  setSettings(settings: HudSettings) {
    this._settings = settings;
    this._resolved = takeSettings(defaultHudSettings(), settings);
    writeSettings(this);
  }

  /**
   * Turn it to the way the aircraft faces in the group.
   * @param frame Which ways are forward and up
   */
  setFrame(frame: HudOrientation) {
    const aft = new Vector3();
    const up = new Vector3();
    const left = new Vector3();

    canonicalFrame(frame).extractBasis(aft, up, left);
    this._frame.makeBasis(left.negate(), up, aft);
  }

  /**
   * Show one thing more, or one of the defaults another way: one with a
   * default's name takes its place, until it is taken off.
   * @param symbol One of ours, `hudReadout()` say, or your own
   * @returns How to take it off
   */
  addSymbol(symbol: HudSymbol): MountedSymbol {
    // Its own entry, so one added twice is taken off once
    const entry: SymbolEntry = { symbol };

    this._symbols.push(entry);
    this._shown = shownSymbols(this._symbols);

    return {
      remove: () => {
        const at = this._symbols.indexOf(entry);

        if (at === -1) return;

        this._symbols.splice(at, 1);
        this._shown = shownSymbols(this._symbols);
      },
    };
  }

  /** Start the most it has pulled over, from what it pulls now */
  resetPeakLoadFactor() {
    this._situation.peakLoadFactor = 1;
    this._readPeak();
  }

  /** Free the GPU resources. It cannot be used afterwards */
  dispose() {
    this.group.removeFromParent();
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }

  /** Say so when the peak has changed. @internal */
  _readPeak() {
    const peakLoadFactor = Math.round(this._situation.peakLoadFactor * 10) / 10;

    if (peakLoadFactor === this._state.peakLoadFactor) return;

    this._state = { peakLoadFactor };
    this._notify();
  }
}
