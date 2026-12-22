import {
  capture_views,
  SEA_LEVEL_K,
  SEA_LEVEL_PA,
  type CaptureOptions,
} from "@aeronautic/core";
import {
  default_vapor_airframe,
  measure_airframe,
  type MeasuredAirframe,
  type VaporAirframe,
} from "@aeronautic/wing-vapor";
import {
  trapezoid_shape,
  shape_station,
  type WingShape,
} from "@aeronautic/wing-vapor/physics";
import { type Object3D, Vector3 } from "three";
import {
  drag_table,
  lift_tables,
  stall_angles,
  WAVE_DRAG_EFFICIENCY,
} from "./aerodynamics";
import {
  body_frame,
  measure_body,
  measure_controls,
  measure_fins,
  type BodyShape,
  type ControlPanel,
  type FinShape,
  type MovingSurface,
} from "./measure";
import { breathes_air, no_thrust, settings_thrust } from "./thrust";
import {
  STRIP,
  STRIP_STRIDE,
  type Aircraft,
  type AircraftEngine,
  type EngineSettings,
  type FlightLimits,
  type LiftingSurface,
  type Vec3,
} from "./types";

// From a model and its engines to an aircraft that can be flown
//
// The shape is measured: the wing station by station, a tailplane or a canard,
// the fins, the body and where the control surfaces are. What cannot be seen
// is given: the mass, where it is centred, and the engines. The rest is
// estimated from those two, and can be given instead

/**
 * What a model's shape says, before it has a mass or an engine: plain
 * numbers, so it can be measured once and kept.
 */
export type AircraftShape = {
  wing: MeasuredAirframe;
  body: BodyShape;
  fins: FinShape | null;
  controls: ControlPanel[];
};

/**
 * One engine, as given.
 */
export type EngineInput = {
  /** What it is: the afterburner's params, resolved */
  settings: EngineSettings;

  /**
   * Where its exhaust leaves: a node of the model, or a point in the model's
   * frame, metres
   */
  at: Object3D | Vec3;

  /** How far its nozzle turns, radians: thrust vectoring. Fixed by default */
  vectoring?: { pitchRad?: number; yawRad?: number };

  /**
   * Its rated thrust standing at sea level, newtons: at full power, and dry.
   * Left out, the settings' own
   */
  maxThrustN?: number;
  dryThrustN?: number;
};

/**
 * Everything about an aircraft its shape does not say.
 */
export type AircraftOptions = {
  massKg: number;

  /** Its engines. None for a glider */
  engines?: readonly EngineInput[];

  /** The centre of mass in the model's frame, metres. Its origin by default */
  centreOfMass?: Vec3;

  /**
   * Its moments of inertia: pitch, yaw and roll, kg m². By default from the
   * mass, the span and the length, at a jet fighter's radii of gyration
   */
  inertiaKgM2?: Vec3;

  /** How sharp the wing's leading edge is, 0 to 1. 1 by default, a fighter's */
  leadingEdgeSharpness?: number;

  /**
   * The equivalent skin friction coefficient: 0.0035 for a fighter (the
   * default), 0.0026 for an airliner
   */
  skinFriction?: number;

  /** How much worse than the ideal body its volume is laid out, 2 by default */
  waveDragEfficiency?: number;

  limits?: Partial<FlightLimits>;
  control?: "fly-by-wire" | "direct";
  spoolS?: number;
  controlRate?: number;

  /** Which way the model faces, as it was measured */
  forward?: Vec3;
  up?: Vec3;
};

/**
 * How to measure a model: as core's capture, about the model's own origin, and
 * its moving parts, from `@aeronautic/controls`.
 */
export type MeasureOptions = Omit<CaptureOptions, "position"> & {
  surfaces?: readonly MovingSurface[];
};

/**
 * Measure a model: about a third of a second for a detailed one, once.
 * @param object The model
 * @param options Its frame and which meshes to keep, as the capture's, and
 *   its moving parts, from `@aeronautic/controls`
 * @returns The shape
 */
export const measure_shape = (
  object: Object3D,
  options: MeasureOptions = {},
): AircraftShape => {
  const views = capture_views(object, options);
  const wing = measure_airframe(views);

  // The wing's upper skin, at its thickest
  const skin = (out: number) => {
    const station = shape_station(wing.shape, out);

    return station.midM + (station.thickness * station.chordM) / 2;
  };

  return {
    wing,
    body: measure_body(views, Math.max(wing.shape.rootSpanM, 0.3)),
    fins: measure_fins(views, skin),
    controls: measure_controls(object, options.surfaces ?? [], options),
  };
};

// Radii of gyration over half the length each turn is about, squared: a jet
// fighter's (Raymer, Aircraft Design)
const GYRATION_ROLL = 0.23 ** 2;
const GYRATION_PITCH = 0.38 ** 2;
const GYRATION_YAW = 0.52 ** 2;

// Strips a side on the wing, and on anything smaller
const WING_STRIPS = 10;
const SMALL_STRIPS = 4;

// How much of a full pitch or roll an elevon does, as controls' mixer shares it
const ELEVON_PITCH = 0.6;

// What a hinge's gap and the boundary layer take off a control's ideal effect
const CONTROL_EFFICIENCY = 0.8;

/**
 * How much of a control's deflection the whole section feels as angle, slower
 * than sound: thin-airfoil theory's.
 * @param share The control's chord over the section's
 * @returns 0 to 1
 */
export const control_effect = (share: number): number => {
  const e = Math.min(Math.max(share, 0), 1);
  const theta = Math.acos(2 * e - 1);
  const ideal = 1 - (theta - Math.sin(theta)) / Math.PI;

  return ideal * (CONTROL_EFFICIENCY + (1 - CONTROL_EFFICIENCY) * e ** 4);
};

/**
 * Add one panel's effect to a strip.
 * @param strips The strips
 * @param at Where the strip starts
 * @param panel The panel
 * @param chord_m The strip's chord
 * @param covered How much of the strip the panel covers, 0 to 1
 */
const add_control = (
  strips: Float64Array,
  at: number,
  panel: ControlPanel,
  chord_m: number,
  covered: number,
) => {
  const whole = panel.kind === "stabilator" || panel.kind === "canard";
  const share = whole ? 1 : Math.min(panel.chordM / Math.max(chord_m, 1e-3), 1);
  const slow = control_effect(share) * covered * panel.throwRad;
  const fast = share * covered * panel.throwRad;

  // Trailing edge down lifts: for a nose up it goes up, for a right wing down
  // the left one's goes down. On the right wing, whose side is +x
  const rolls = panel.side === "left" ? 1 : panel.side === "right" ? -1 : 0;

  const add = (offset: number, gain: number) => {
    strips[at + offset] += slow * gain;
    strips[at + offset + 4] += fast * gain;
  };

  switch (panel.kind) {
    case "elevon":
    case "stabilator":
      add(STRIP.pitch, -ELEVON_PITCH);
      add(STRIP.roll, rolls * (1 - ELEVON_PITCH));
      break;
    case "aileron":
      add(STRIP.roll, rolls);
      break;
    case "elevator":
      add(STRIP.pitch, -1);
      break;
    case "canard":
      add(STRIP.pitch, 1);
      break;
    case "rudder":
      // Trailing edge right pushes the tail left, against the fin's normal
      add(STRIP.yaw, -1);
      break;
    case "flap":
      add(STRIP.flap, 1);
      break;
  }

  strips[at + STRIP.controlAt] = Math.max(1 - share / 2, 0.5);
};

/**
 * How much of one stretch another covers.
 * @param from The stretch
 * @param to Its end
 * @param panel What covers it
 * @returns 0 to 1
 */
const overlap = (
  from: number,
  to: number,
  panel: { from: number; to: number },
): number =>
  Math.max(Math.min(to, panel.to) - Math.max(from, panel.from), 0) /
  Math.max(to - from, 1e-6);

/**
 * A surface's coefficients, before its strips.
 * @param kind What it is
 * @param shape Its planform
 * @param area_m2 Its area, both sides
 * @param strips Its strips
 * @returns The surface
 */
const lifting_surface = (
  kind: LiftingSurface["kind"],
  shape: VaporAirframe,
  area_m2: number,
  strips: Float64Array,
): LiftingSurface => {
  const { stall, burst, apex } = stall_angles(shape);

  return {
    kind,
    areaM2: area_m2,
    sweepTan: Math.tan(shape.leadingEdgeSweepRad),
    stallRad: stall,
    burstRad: burst,
    burstApexRad: apex,
    downwash: 0,
    ...lift_tables(shape),
    strips,
  };
};

/**
 * A pair of wings' strips, from a wing's table.
 * @param shape The table
 * @param count Strips a side
 * @param centre The centre of mass, in the body's axes
 * @param controls Its moving parts
 * @param dihedral_rad Its dihedral
 * @returns The strips, right side then left
 */
const wing_strips = (
  shape: WingShape,
  count: number,
  centre: Vec3,
  controls: readonly ControlPanel[],
  dihedral_rad: number,
): Float64Array => {
  const strips = new Float64Array(count * 2 * STRIP_STRIDE);
  let carried = 0;

  for (let index = 0; index < count; index++) {
    // Closer together at the tip, where the loading falls away
    const edge = (k: number) =>
      shape.semispanM * Math.sin((Math.PI / 2) * (k / count));
    const from = edge(index);
    const to = edge(index + 1);
    const out = (from + to) / 2;
    const station = shape_station(shape, out);

    // The loading is c_l c: as a coefficient times a chord, an area
    const area = station.loading * (to - from);

    carried += area * 2;

    for (const side of [1, -1]) {
      const at = (index + (side < 0 ? count : 0)) * STRIP_STRIDE;

      strips[at + STRIP.x] = side * out - centre[0];
      strips[at + STRIP.y] = station.midM - centre[1];
      strips[at + STRIP.z] = station.leadingM - centre[2];
      strips[at + STRIP.chord] = station.chordM;
      strips[at + STRIP.area] = area;
      strips[at + STRIP.nx] = -side * Math.sin(dihedral_rad);
      strips[at + STRIP.ny] = Math.cos(dihedral_rad);
      strips[at + STRIP.outboard] = side;
      strips[at + STRIP.controlAt] = 0.5;

      for (const panel of controls) {
        const mine =
          panel.side === "centre" ||
          (panel.side === "right" ? side > 0 : side < 0);

        const covered = overlap(from, to, panel);

        if (mine && covered > 0)
          add_control(strips, at, panel, station.chordM, covered);
      }
    }
  }

  // Shares of the whole
  for (let at = 0; at < strips.length; at += STRIP_STRIDE)
    strips[at + STRIP.area] /= carried;

  return strips;
};

/**
 * The fins' strips.
 * @param fins The fin or the pair
 * @param centre The centre of mass, in the body's axes
 * @param controls The rudders
 * @returns The strips
 */
const fin_strips = (
  fins: FinShape,
  centre: Vec3,
  controls: readonly ControlPanel[],
): Float64Array => {
  const strips = new Float64Array(fins.count * SMALL_STRIPS * STRIP_STRIDE);
  let carried = 0;

  for (let index = 0; index < SMALL_STRIPS; index++) {
    const along = (index + 0.5) / SMALL_STRIPS;
    const chord = fins.rootChordM + (fins.tipChordM - fins.rootChordM) * along;
    const step = fins.heightM / SMALL_STRIPS;
    const height = fins.heightM * along;

    for (let fin = 0; fin < fins.count; fin++) {
      const side = fins.count === 1 ? 0 : fin === 0 ? 1 : -1;
      const at = (fin * SMALL_STRIPS + index) * STRIP_STRIDE;

      strips[at + STRIP.x] =
        side * (fins.offsetM + height * Math.tan(fins.cantRad)) - centre[0];
      strips[at + STRIP.y] = fins.rootM + height - centre[1];
      strips[at + STRIP.z] =
        fins.leadingM + height * Math.tan(fins.sweepRad) - centre[2];
      strips[at + STRIP.chord] = chord;
      strips[at + STRIP.area] = chord;
      strips[at + STRIP.nx] = Math.cos(fins.cantRad);
      strips[at + STRIP.ny] = -side * Math.sin(fins.cantRad);
      strips[at + STRIP.controlAt] = 0.5;
      carried += chord;

      for (const panel of controls) {
        const mine =
          side === 0 ||
          panel.side === "centre" ||
          (panel.side === "right" ? side > 0 : side < 0);

        const covered = overlap(
          fins.rootM + height - step / 2,
          fins.rootM + height + step / 2,
          panel,
        );

        if (mine && covered > 0) add_control(strips, at, panel, chord, covered);
      }
    }
  }

  for (let at = 0; at < strips.length; at += STRIP_STRIDE)
    strips[at + STRIP.area] /= carried;

  return strips;
};

/**
 * Moving parts for a model that has none to find: elevons on a tailless wing,
 * or ailerons and an elevator, and a rudder on every fin.
 * @param shape The shape
 * @returns Panels a quarter of the chord deep
 */
const assumed_controls = ({ wing, fins }: AircraftShape): ControlPanel[] => {
  const { semispanM: semispan_m, rootSpanM: root_m, secondary } = wing.shape;
  const panels: ControlPanel[] = [];
  const throw_rad = (25 * Math.PI) / 180;

  for (const side of ["left", "right"] as const) {
    const from = secondary ? semispan_m * 0.55 : root_m;
    const to = semispan_m * 0.95;

    panels.push({
      kind: secondary ? "aileron" : "elevon",
      side,
      from,
      to,
      chordM: shape_station(wing.shape, (from + to) / 2).chordM * 0.25,
      throwRad: throw_rad,
    });

    if (secondary)
      panels.push({
        kind: secondary.kind === "canard" ? "canard" : "elevator",
        side,
        from: 0,
        to: secondary.semispanM,
        chordM: (secondary.areaM2 / secondary.semispanM / 2) * 0.3,
        throwRad: throw_rad,
      });
  }

  if (fins)
    panels.push({
      kind: "rudder",
      side: "centre",
      from: fins.rootM,
      to: fins.rootM + fins.heightM,
      chordM: ((fins.rootChordM + fins.tipChordM) / 2) * 0.28,
      throwRad: throw_rad,
    });

  return panels;
};

/**
 * One engine, from what was given.
 * @param input The engine
 * @param object The model its node is in, if it is a node
 * @param to_body From the model's frame to the body's axes about the mass
 * @returns The engine
 */
const resolve_engine = (
  input: EngineInput,
  object: Object3D | null,
  to_body: (point: Vector3) => Vector3,
): AircraftEngine => {
  const { settings, at } = input;
  const breathes = breathes_air(settings);
  const point = new Vector3();

  if ("isObject3D" in at) {
    at.updateWorldMatrix(true, false);
    point.setFromMatrixPosition(at.matrixWorld);
    object?.updateWorldMatrix(true, false);
    object?.worldToLocal(point);
  } else {
    point.fromArray(at);
  }

  to_body(point);

  const standing = (throttle: number) =>
    settings_thrust(
      settings,
      breathes,
      throttle,
      SEA_LEVEL_PA,
      SEA_LEVEL_K,
      0,
      0,
      no_thrust(),
    ).grossN;

  const { maxThrustN: max_n, dryThrustN: dry_n } = input;
  const scale = (rated: number | undefined, throttle: number) =>
    rated === undefined ? undefined : rated / Math.max(standing(throttle), 1);

  const reheat = scale(max_n, 1.1);
  const dry = scale(dry_n, 1);

  // Only the numbers, so that an AfterburnerParams and its Color can be given
  return {
    settings: {
      nozzleRadiusM: settings.nozzleRadiusM,
      exitMach: settings.exitMach,
      pressureRatio: settings.pressureRatio,
      exitTemperatureK: settings.exitTemperatureK,
      dryTemperatureK: settings.dryTemperatureK,
      gamma: settings.gamma,
      molarMassGPerMol: settings.molarMassGPerMol,
      designTemperatureK: settings.designTemperatureK,
    },
    breathes,
    at: [point.x, point.y, point.z],
    vectorPitchRad: Math.abs(input.vectoring?.pitchRad ?? 0),
    vectorYawRad: Math.abs(input.vectoring?.yawRad ?? 0),
    dryScale: dry ?? reheat ?? 1,
    reheatScale: reheat ?? dry ?? 1,
  };
};

/**
 * An aircraft, from its shape and what the shape does not say.
 * @param shape What was measured
 * @param options The mass, the engines, and anything to say outright
 * @param object The model, if an engine is given as a node of it
 * @returns The aircraft, ready to fly
 */
export const build_aircraft = (
  shape: AircraftShape,
  options: AircraftOptions,
  object: Object3D | null = null,
): Aircraft => {
  const mass_kg = Math.max(options.massKg, 1);
  const frame = body_frame(options);
  const back = frame.clone().invert();
  const centre_of_mass = options.centreOfMass ?? [0, 0, 0];
  const middle = new Vector3().fromArray(centre_of_mass).applyQuaternion(back);
  const centre: Vec3 = [middle.x, middle.y, middle.z];

  const airframe: VaporAirframe = {
    ...default_vapor_airframe(),
    ...shape.wing.airframe,
    massKg: mass_kg,
    leadingEdgeSharpness: options.leadingEdgeSharpness ?? 1,
  };

  const controls =
    shape.controls.length > 0 ? shape.controls : assumed_controls(shape);
  const on = (...kinds: string[]) =>
    controls.filter((panel) => kinds.includes(panel.kind));

  const { shape: wing } = shape.wing;
  const { secondary } = wing;
  const area_m2 =
    (airframe.spanM * (airframe.rootChordM + airframe.tipChordM)) / 2;

  const surfaces = [
    lifting_surface(
      "wing",
      airframe,
      area_m2,
      wing_strips(
        wing,
        WING_STRIPS,
        centre,
        on("aileron", "flap", "elevon"),
        airframe.dihedralRad,
      ),
    ),
  ];

  if (secondary) {
    const root_m = Math.max(
      secondary.areaM2 / secondary.semispanM - secondary.tipChordM,
      secondary.tipChordM,
    );

    // Its trailing edge taken as straight across: only its tip is measured
    const small: VaporAirframe = {
      ...airframe,
      spanM: secondary.semispanM * 2,
      rootChordM: root_m,
      tipChordM: secondary.tipChordM,
      leadingEdgeSweepRad: Math.atan(
        (root_m - secondary.tipChordM) / secondary.semispanM,
      ),
      apexM: secondary.tipLeadingM + secondary.tipChordM - root_m,
      wingHeightM: secondary.tipHeightM,
      dihedralRad: 0,
      rootSpanM: 0,
    };

    const made = lifting_surface(
      secondary.kind,
      small,
      secondary.areaM2,
      wing_strips(
        trapezoid_shape(small),
        SMALL_STRIPS,
        centre,
        on("stabilator", "canard", "elevator"),
        0,
      ),
    );

    // Behind an elliptic wing the air comes down at 2 C_L / (π AR)
    if (secondary.kind === "tail")
      made.downwash =
        (2 * area_m2) / (Math.PI * airframe.spanM * airframe.spanM);

    surfaces.push(made);
  }

  if (shape.fins) {
    const { fins } = shape;
    const area = ((fins.rootChordM + fins.tipChordM) / 2) * fins.heightM;

    // The body under it mirrors it: twice the span for what it lifts
    const mirrored: VaporAirframe = {
      ...airframe,
      spanM: fins.heightM * 2,
      rootChordM: fins.rootChordM,
      tipChordM: fins.tipChordM,
      leadingEdgeSweepRad: fins.sweepRad,
    };

    surfaces.push(
      lifting_surface(
        "fin",
        mirrored,
        area * fins.count,
        fin_strips(fins, centre, on("rudder")),
      ),
    );
  }

  const engines = (options.engines ?? []).map((engine) =>
    resolve_engine(engine, object, (point) =>
      point.applyQuaternion(back).sub(middle),
    ),
  );

  const { body } = shape;

  // What the inlets swallow does not have to go round
  const inlets = engines.reduce(
    (sum, { breathes, settings }) =>
      sum + (breathes ? Math.PI * settings.nozzleRadiusM ** 2 : 0),
    0,
  );

  const span = airframe.spanM;
  const length = body.lengthM;
  const quarter = mass_kg / 4;

  return {
    massKg: mass_kg,
    inertiaKgM2: options.inertiaKgM2 ?? [
      quarter * GYRATION_PITCH * length ** 2,
      quarter * GYRATION_YAW * ((span + length) / 2) ** 2,
      quarter * GYRATION_ROLL * span ** 2,
    ],
    centreOfMass: centre_of_mass,
    frame: [frame.x, frame.y, frame.z, frame.w],
    wingAreaM2: area_m2,
    spanM: span,
    surfaces,
    engines,
    dragAreaM2: drag_table({
      wettedAreaM2: body.wettedAreaM2,
      skinFriction: options.skinFriction ?? 0.0035,
      crossSectionM2: Math.max(
        body.crossSectionM2 - inlets,
        body.crossSectionM2 / 2,
      ),
      lengthM: length,
      waveDragEfficiency: options.waveDragEfficiency ?? WAVE_DRAG_EFFICIENCY,
      wing: airframe,
    }),
    bodyVolumeM3: body.volumeM3,
    sideAreaM2: body.sideAreaM2,
    sideAreaAtM: body.sideAreaAtM - centre[2],
    gearDragM2: 0.02 * area_m2,
    airbrakeDragM2: 0.05 * area_m2,
    flapDragM2: 0.03 * area_m2,
    limits: {
      maxLoadFactor: 9,
      minLoadFactor: -3,
      maxAngleOfAttackRad: (28 * Math.PI) / 180,
      rollRateRadPerS: (220 * Math.PI) / 180,
      sideslipRad: (10 * Math.PI) / 180,
      ...options.limits,
    },
    control: options.control ?? "fly-by-wire",
    spoolS: options.spoolS ?? 0.8,
    controlRate: options.controlRate ?? 3,
  };
};

/**
 * An aircraft straight from its model: `measure_shape`, then
 * `build_aircraft`.
 * @param object The model
 * @param options The mass, the engines, the moving parts, and how to measure
 * @returns The aircraft, ready to fly
 */
export const create_aircraft = (
  object: Object3D,
  options: AircraftOptions & MeasureOptions,
): Aircraft => build_aircraft(measure_shape(object, options), options, object);
