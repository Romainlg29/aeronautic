import {
  canonical_frame,
  type AirframeViews,
  type CaptureFrame,
  type DepthView,
} from "@aeronautic/core";
import {
  Matrix4,
  Matrix3,
  type Mesh,
  type Object3D,
  Quaternion,
  Vector3,
} from "three";

// What flying needs measured that the vapour does not: how much skin the air
// rubs on, how fat the aircraft is at its fattest, its fins, and where its
// control surfaces are
//
// The views are core's, in the canonical frame: x aft, y up, z out along the
// left wing. All of this hands back the body's axes, x right, y up, z aft

/**
 * A part that moves in the air. `@aeronautic/controls`' `ControlSurface` is
 * one: `rig.surfaces` or `find_surfaces(model)` can be given as they are.
 */
export type MovingSurface = {
  /** `elevon`, `aileron`, `elevator`, `stabilator`, `canard`, `rudder` or `flap` */
  kind: string;
  side: "left" | "right" | "centre";
  node: Object3D;

  /** Its limits, in its own unit, and radians per unit */
  min: number;
  max: number;
  scale: number;
};

/**
 * A moving part, measured.
 */
export type ControlPanel = {
  kind: string;
  side: "left" | "right" | "centre";

  /** How far out it starts and stops, metres; or for a rudder, how high */
  from: number;
  to: number;

  /** Its chord, on average, metres */
  chordM: number;

  /** How far it turns either way, radians */
  throwRad: number;
};

/**
 * A fin, or a pair of them, measured.
 */
export type FinShape = {
  /** 1 on the centre line, 2 either side of it */
  count: number;

  /** How far out each stands at its root, and how it leans out, radians */
  offsetM: number;
  cantRad: number;

  /** Its root's height, how tall it is, and its chords */
  rootM: number;
  heightM: number;
  rootChordM: number;
  tipChordM: number;

  /** Its root's leading edge, aft of the origin, and its sweep */
  leadingM: number;
  sweepRad: number;
};

/**
 * The body, as drag and stability see it.
 */
export type BodyShape = {
  wettedAreaM2: number;
  crossSectionM2: number;
  lengthM: number;
  volumeM3: number;
  sideAreaM2: number;
  sideAreaAtM: number;
};

/**
 * How many pixels of a view hit something.
 * @param view The view
 * @returns Their area, m²
 */
const silhouette = (view: DepthView): number => {
  let hit = 0;

  for (const near of view.near) if (!Number.isNaN(near)) hit++;

  return hit * view.cellM * view.cellM;
};

/**
 * The coordinate a pixel's centre is at.
 * @param view The view
 * @param axis 0 along its width, 1 along its height
 * @param pixel Which
 * @returns Metres
 */
const at = (view: DepthView, axis: 0 | 1, pixel: number): number =>
  view.origin[axis] + (pixel + 0.5) * view.cellM;

/**
 * Read a view by the axes it is asked for, whichever way it is stored.
 * @param view The view
 * @param first The axis of the first index
 * @returns How many pixels each way, and the pixel at a pair of them
 */
const oriented = (view: DepthView, first: number) => {
  const straight = view.across[0] === first;

  return {
    along: straight ? view.width : view.height,
    across: straight ? view.height : view.width,
    pixel: (a: number, b: number) =>
      straight ? b * view.width + a : a * view.width + b,
    first: (a: number) => at(view, straight ? 0 : 1, a),
    second: (b: number) => at(view, straight ? 1 : 0, b),
  };
};

/**
 * The body and skin, from the views.
 *
 * What the air wets is estimated as Raymer does, from the silhouettes above
 * and beside: 3.4 times their average for an aircraft's sections. The volume
 * and the cross-section are the depth between the views above and below, the
 * volume that of the body alone.
 * @param views The six views
 * @param body_half_m How far out the body goes from the centre line
 * @returns The body
 */
export const measure_body = (
  views: AirframeViews,
  body_half_m: number,
): BodyShape => {
  const { top, side } = views;
  const plan = oriented(top, 0);

  // The wing's does not turn the aircraft broadside: only the body's counts
  let volume = 0;
  let largest = 0;

  for (let a = 0; a < plan.along; a++) {
    let section = 0;

    for (let b = 0; b < plan.across; b++) {
      const pixel = plan.pixel(a, b);
      const depth = top.far[pixel] - top.near[pixel];

      if (!(depth > 0)) continue;

      section += depth * top.cellM;

      if (Math.abs(plan.second(b)) <= body_half_m)
        volume += depth * top.cellM * top.cellM;
    }

    largest = Math.max(largest, section);
  }

  const profile = oriented(side, 0);
  let area = 0;
  let moment = 0;

  for (let a = 0; a < profile.along; a++) {
    for (let b = 0; b < profile.across; b++) {
      if (Number.isNaN(side.near[profile.pixel(a, b)])) continue;

      area += 1;
      moment += profile.first(a);
    }
  }

  return {
    wettedAreaM2: (3.4 * (silhouette(top) + silhouette(side))) / 2,
    crossSectionM2: largest,
    lengthM: Math.max(views.max[0] - views.min[0], 1e-3),
    volumeM3: volume,
    sideAreaM2: area * side.cellM * side.cellM,
    sideAreaAtM: area > 0 ? moment / area : 0,
  };
};

// A fin rises at least this far over the body it stands on, and stands on the
// aft part of it: ahead of that is a canopy
const FIN_MIN_HEIGHT_M = 0.25;
const FIN_AFT = 0.55;

// Down a fin its chord grows a little a row. Where it leaps it has met what it
// stands on
const FIN_LEAP = 1.35;

/**
 * Fit a straight line through points.
 * @param points Each a height and a value
 * @returns The value at a height
 */
const line = (points: readonly (readonly [number, number])[]) => {
  const count = points.length;
  const my = points.reduce((sum, [y]) => sum + y, 0) / count;
  const mv = points.reduce((sum, [, v]) => sum + v, 0) / count;
  let over = 0;
  let under = 0;

  for (const [y, v] of points) {
    over += (y - my) * (v - mv);
    under += (y - my) ** 2;
  }

  const slope = under > 0 ? over / under : 0;

  return { slope, at: (y: number) => mv + slope * (y - my) };
};

/**
 * Find the fins, from the side: what stands over the aft body.
 *
 * Read from the tip down, row by row, until the chord leaps where they meet
 * the body; then straight edges through the rows, carried down to the skin
 * they stand on.
 * @param views The six views
 * @param skin How high the skin is, this far out from the centre line
 * @returns The fin or the pair, or null for an aircraft with none
 */
export const measure_fins = (
  views: AirframeViews,
  skin: (out: number) => number,
): FinShape | null => {
  const { side } = views;
  const profile = oriented(side, 0);
  const cell = side.cellM;
  const from = views.min[0] + (views.max[0] - views.min[0]) * FIN_AFT;

  type Row = { y: number; lead: number; trail: number; out: number };

  const rows: Row[] = [];

  for (let b = 0; b < profile.across; b++) {
    let lead = Infinity;
    let trail = -Infinity;
    let out = 0;
    let hits = 0;

    for (let a = 0; a < profile.along; a++) {
      const x = profile.first(a);
      const pixel = profile.pixel(a, b);

      if (x < from || Number.isNaN(side.near[pixel])) continue;

      lead = Math.min(lead, x - cell / 2);
      trail = Math.max(trail, x + cell / 2);
      out += (side.far[pixel] - side.near[pixel]) / 2;
      hits++;
    }

    if (hits > 1)
      rows.push({ y: profile.second(b), lead, trail, out: out / hits });
  }

  rows.sort((p, q) => q.y - p.y);

  // The tip's own row is part empty, so growing starts from the one under it
  const kept: Row[] = [];

  for (const row of rows) {
    const above = kept[kept.length - 1];

    if (
      above &&
      kept.length > 1 &&
      row.trail - row.lead > (above.trail - above.lead) * FIN_LEAP + cell
    )
      break;

    if (above && row.y < skin(above.out)) break;

    kept.push(row);
  }

  if (kept.length < 3) return null;

  const tip = kept[0].y + cell / 2;
  const read = kept.slice(1);
  const fit = (value: (row: Row) => number) =>
    line(read.map((row) => [row.y, value(row)] as const));

  const lead = fit((row) => row.lead);
  const trail = fit((row) => row.trail);
  const out = fit((row) => row.out);

  // Half as far apart as they are wide is one fin's thickness; more is a pair
  const pair = out.at(tip) > 0.3;
  const lowest = read[read.length - 1].y;
  const root = Math.min(skin(pair ? out.at(lowest) : 0), lowest);
  const height = tip - root;

  if (height < FIN_MIN_HEIGHT_M) return null;

  return {
    count: pair ? 2 : 1,
    offsetM: pair ? Math.max(out.at(root), 0) : 0,
    cantRad: pair ? Math.atan(out.slope) : 0,
    rootM: root,
    heightM: height,
    rootChordM: Math.max(trail.at(root) - lead.at(root), cell),
    tipChordM: Math.max(trail.at(tip) - lead.at(tip), cell),
    leadingM: lead.at(root),
    sweepRad: Math.max(Math.atan(lead.slope), 0),
  };
};

const scratch_a = new Vector3();
const scratch_b = new Vector3();
const scratch_c = new Vector3();

/**
 * Measure the moving parts, where they are now: pose them at rest first.
 *
 * Each is its meshes' triangles seen from above, or for a rudder from the
 * side: how far they reach, and their area over that, which is the chord
 * whatever the hinge's sweep.
 * @param object The model
 * @param surfaces Its moving parts
 * @param frame Which way it faces
 * @returns Those that turn the aircraft
 */
export const measure_controls = (
  object: Object3D,
  surfaces: readonly MovingSurface[],
  frame: CaptureFrame = {},
): ControlPanel[] => {
  object.updateWorldMatrix(true, true);

  const into = object.matrixWorld
    .clone()
    .multiply(canonical_frame(frame))
    .invert();
  const matrix = new Matrix4();
  const panels: ControlPanel[] = [];

  for (const surface of surfaces) {
    if (
      !/^(elevon|aileron|elevator|stabilator|canard|rudder|flap)$/.test(
        surface.kind,
      )
    )
      continue;

    const upright = surface.kind === "rudder";
    let low = Infinity;
    let high = -Infinity;
    let area = 0;

    surface.node.traverse((node) => {
      const mesh = node as Mesh;
      const position = mesh.isMesh && mesh.geometry.getAttribute("position");

      if (!position) return;

      const index = mesh.geometry.getIndex();
      const count = index ? index.count : position.count;

      matrix.multiplyMatrices(into, mesh.matrixWorld);

      const corner = (target: Vector3, at_index: number) =>
        target
          .fromBufferAttribute(
            position,
            index ? index.getX(at_index) : at_index,
          )
          .applyMatrix4(matrix);

      for (let at_index = 0; at_index + 2 < count; at_index += 3) {
        corner(scratch_a, at_index);
        corner(scratch_b, at_index + 1);
        corner(scratch_c, at_index + 2);

        for (const point of [scratch_a, scratch_b, scratch_c]) {
          const reach = upright ? point.y : Math.abs(point.z);

          low = Math.min(low, reach);
          high = Math.max(high, reach);
        }

        scratch_b.sub(scratch_a);
        scratch_c.sub(scratch_a);
        scratch_b.cross(scratch_c);

        // Both skins of a closed panel face the view, so half of each half
        area += Math.abs(upright ? scratch_b.z : scratch_b.y) / 4;
      }
    });

    if (!(high - low > 1e-2) || area <= 0) continue;

    panels.push({
      kind: surface.kind,
      side: surface.side,
      from: low,
      to: high,
      chordM: area / (high - low),
      throwRad:
        Math.max(Math.abs(surface.min), Math.abs(surface.max)) *
        Math.abs(surface.scale),
    });
  }

  return panels;
};

/**
 * The body's axes in the model's frame: x right, y up, z aft.
 * @param frame Which way the model faces
 * @returns The turn from one to the other
 */
export const body_frame = (frame: CaptureFrame = {}): Quaternion => {
  const canonical = new Matrix3().setFromMatrix4(canonical_frame(frame));
  const [ax, ay, az, ux, uy, uz, lx, ly, lz] = canonical.elements;

  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(
      new Vector3(-lx, -ly, -lz),
      new Vector3(ux, uy, uz),
      new Vector3(ax, ay, az),
    ),
  );
};
