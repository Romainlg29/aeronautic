import type { FloatNode, Vector2Node } from "@aeronautic/core";
import {
  fract,
  clamp,
  float,
  max,
  abs,
  smoothstep,
  sqrt,
  exp2,
  exp,
  min,
  mix,
  pow,
} from "three/tsl";
import {
  type PlumeJetNodes,
  type PlumeProfileNodes,
  PLUME_EPSILON,
} from "../plumeTypes";

// The barrel shock around each cell, as shares of the inviscid core: where it
// leaves the Mach disk's rim, how far it bows out mid-cell, and how thin the
// heated sheet behind it is
const BARREL_RIM = 0.55;

const BARREL_BOW = 0.35;

const BARREL_WIDTH = 0.06;

// How hot that sheet is against the gas behind a disk
const BARREL_HEAT = 0.55;

type ShockCellInput = {
  x: FloatNode;
  spacing: FloatNode;
  jet: PlumeJetNodes;
  radial: FloatNode;
  profile: PlumeProfileNodes;
  footprint: Vector2Node;
};

// Behind a Mach disk the gas is nearly at rest and at its stagnation
// temperature; the fan off the lip then cools it far below the jet. A
// blackbody makes that a few hundred times brighter behind the disk

/**
 * How much of this point is the hot gas behind a disk, or the barrel shock's sheet.
 * @internal
 */
export const shockCell = ({
  x,
  spacing,
  jet,
  radial,
  profile,
  footprint,
}: ShockCellInput) => {
  const cells = x.div(spacing).sub(jet.firstDisk);

  const behind = fract(cells);

  // The inviscid core the shocks live in, eaten in by the mixing layer
  const inviscid = jet.radius
    .mul(
      clamp(
        float(1).sub(x.div(max(jet.shockLength, PLUME_EPSILON)).mul(0.65)),
        0.12,
        1,
      ),
    )
    .toVar();

  // Measured from the axis itself: the eddies live in the mixing layer, and
  // the inviscid core they have not reached yet is exactly where the shocks are
  const radialShare = radial.div(max(inviscid, PLUME_EPSILON));

  // The hot gas behind each disk: a lozenge, sharp where the disk stands and
  // tapering as the fan eats into it. The relaxation sets how much of the
  // cell it fills
  const hotLength = clamp(
    float(2.5).div(max(profile.shockRelaxation, 0.5)),
    0.05,
    0.9,
  );

  const lozenge = abs(behind.sub(hotLength.mul(0.5)))
    .div(hotLength.mul(0.5))
    .add(radialShare.div(0.85));

  // Hottest right behind the disk, cooling as the gas runs on behind it
  const recovering = float(1).sub(clamp(behind.div(hotLength), 0, 1).mul(0.55));

  const lozengeHot = float(1)
    .sub(smoothstep(0.2, 1.05, lozenge))
    .mul(recovering);

  // The barrel shock: a thin sheet of heated gas, from the disk's rim out to its
  // widest mid-cell and back in. Seen from astern each cell is a ring; side on,
  // it outlines the diamond
  const barrel = float(BARREL_RIM).add(
    behind.mul(behind.oneMinus()).mul(4 * BARREL_BOW),
  );

  // A sample sees the sheet averaged over how far across the core it reaches,
  // so a coarse step sees it dimmer and wider rather than flickering
  const sideways = sqrt(
    max(footprint.x.mul(footprint.x).sub(footprint.y.mul(footprint.y)), 0),
  ).div(max(inviscid, PLUME_EPSILON));

  const sheetWidth = max(float(BARREL_WIDTH), sideways.mul(0.5));

  const sheet = exp2(radialShare.sub(barrel).div(sheetWidth).pow(2).negate())
    .mul(sheetWidth.reciprocal().mul(BARREL_WIDTH))
    .mul(BARREL_HEAT);

  const hot = max(lozengeHot, sheet);

  return { cells, hot };
};

type ShockGasInput = {
  cells: FloatNode;
  footprint: Vector2Node;
  spacing: FloatNode;
  jet: PlumeJetNodes;
  hot: FloatNode;
  expanding: FloatNode;
  mixture: FloatNode;
  mixed: FloatNode;
  ambient: FloatNode;
};

/**
 * The gas swung hot and cold through the shock train, and how dense it is.
 * @internal
 */
export const shockGas = ({
  cells,
  footprint,
  spacing,
  jet,
  hot,
  expanding,
  mixture,
  mixed,
  ambient,
}: ShockGasInput) => {
  const started = smoothstep(-0.15, 0, cells);

  // A step too coarse to see a cell sees their average, which is about the jet
  const resolved = float(1).sub(
    smoothstep(0.15, 0.6, footprint.y.div(spacing)),
  );

  // Full strength at the first disk, weakening from there as the core is mixed out
  const downstream = max(cells, 0).mul(spacing);

  const swing = jet.shockHeat
    .mul(exp(downstream.div(max(jet.shockLength, PLUME_EPSILON)).negate()))
    .mul(resolved);

  // Hot by the whole swing behind a disk, cold by most of it in the fan, but not
  // at the lip itself, where the gas is still what left the bell
  const cell = hot
    .mul(started)
    .sub(hot.oneMinus().mul(expanding.oneMinus()).mul(0.6));

  // And a reheat's core relit by it: the fuel the exhaust still carries burns
  // behind each disk as well as at the edge, which is most of why its diamonds
  // are yellow-white while the gas between them is dull red
  const disked = hot
    .mul(started)
    .mul(swing.div(max(jet.shockHeat, PLUME_EPSILON)))
    .toVar();

  const relit = jet.reheat.mul(disked).mul(mixture);

  // How dense the gas is against the exit plane's: thinned as it expands, and
  // squeezed back up behind each disk, though never past where it started
  const dense = min(
    mix(jet.thinning, float(1), expanding).mul(
      mix(float(1), jet.compression, disked),
    ),
    1,
  ).toVar();

  // As a ratio, as an isentropic change is: a weak train swings the gas by
  // the same either way, a strong one heats it severalfold behind the disk
  // and cools it by a share in the fan, never past absolute zero
  const shocked = mixed
    .add(mixed.sub(ambient).mul(pow(swing.add(1), cell).sub(1)))
    .add(relit)
    .toVar();

  return { shocked, dense };
};
