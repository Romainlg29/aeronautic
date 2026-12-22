import {
  bodyCriticalMach,
  bodyRadius,
  coneDeficit,
  coneStrength,
} from "../field/cone";
import {
  CONE_RECOMPRESSION,
  CONE_SHOCK_LEAN,
  CONE_SHOCK_SONIC,
  CONE_SHOCK_SUBSONIC,
  CONE_SHOCK_SUPERSONIC,
  CONE_SHOCK_THICKNESS,
  CONE_STRENGTH,
  POCKET_GROWTH,
  SUPERSONIC_FADE,
} from "../vaporConstants";
import {
  type VaporBox,
  type VaporField,
  type VaporGeometry,
} from "../vaporTypes";
import { smoothstep } from "../math";

/** How many places along the body its strongest suction is looked for at */
const LOOKS = 40;

/** Nothing fogs further out than this, metres */
const FURTHEST_METERS = 80;

/**
 * Write what the body's flow is. Below its critical Mach number it has no
 * pocket: its suction recompresses smoothly. Past it the pocket grows within a
 * few hundredths, ended by a shock that runs aft to the tail by Mach one.
 */
const writeCone = (field: VaporField) => {
  const { mach } = field;
  const ratio = field.bodyRadiusMeters / field.bodyLengthMeters;
  const strength =
    ratio > 0 ? CONE_STRENGTH * ratio * ratio * Math.log(1 / ratio) : 0;
  const critical = bodyCriticalMach(strength, ratio);
  const growth = smoothstep(critical, critical + POCKET_GROWTH, mach);

  field.coneStrength = coneStrength(strength, ratio, mach, growth);
  field.coneShockWidth =
    CONE_RECOMPRESSION + (CONE_SHOCK_THICKNESS - CONE_RECOMPRESSION) * growth;
  field.coneShock =
    CONE_SHOCK_SUBSONIC +
    (CONE_SHOCK_SONIC - CONE_SHOCK_SUBSONIC) *
      smoothstep(critical, 1.01, mach) +
    (CONE_SHOCK_SUPERSONIC - CONE_SHOCK_SONIC) *
      smoothstep(1, SUPERSONIC_FADE[0] + 0.03, mach);
};

/** The deficit so far out from the body's axis, at a share of its length */
const deficitOut = (
  geometry: VaporGeometry,
  share: number,
  outMeters: number,
): number => {
  const { bodyLengthMeters, noseMeters, bodyHeightMeters } = geometry.field;

  return coneDeficit(
    geometry,
    share * bodyLengthMeters - noseMeters,
    bodyHeightMeters + outMeters,
    0,
  );
};

/** Out from the body's widest part, where it no longer condenses */
const coneReach = (geometry: VaporGeometry, needed: number): number => {
  const share = geometry.field.coneShock - 0.02;

  if (deficitOut(geometry, share, FURTHEST_METERS) > needed) {
    return FURTHEST_METERS;
  }

  let low = bodyRadius(geometry.field, share);
  let high = FURTHEST_METERS;

  for (let step = 0; step < 32 && low < high; step++) {
    const middle = (low + high) / 2;

    if (deficitOut(geometry, share, middle) > needed) low = middle;
    else high = middle;
  }

  return low;
};

/**
 * Bound the vapour cone.
 * @param geometry The field, whose cone is written
 * @param needed The deficit that condenses
 * @returns A box round it if it can fog
 * @internal
 */
export const boundCone = (
  geometry: VaporGeometry,
  needed: number,
): VaporBox[] => {
  const { field } = geometry;
  let strongest = 0;

  writeCone(field);

  for (let look = 1; look < LOOKS && look / LOOKS < field.coneShock; look++) {
    const share = look / LOOKS;

    strongest = Math.max(
      strongest,
      deficitOut(geometry, share, bodyRadius(field, share)),
    );
  }

  if (needed >= 1 || strongest <= needed || field.coneFade <= 0) {
    field.coneStrength = 0;

    return [];
  }

  const bound = coneReach(geometry, needed) * 1.15 + 0.2;

  field.coneBoundMeters = bound;

  const shock = field.coneShock + field.coneShockWidth + 0.02;

  return [
    {
      min: [-field.noseMeters, field.bodyHeightMeters - bound, -bound],
      max: [
        shock * field.bodyLengthMeters +
          CONE_SHOCK_LEAN * bound -
          field.noseMeters,
        field.bodyHeightMeters + bound,
        bound,
      ],
    },
  ];
};
