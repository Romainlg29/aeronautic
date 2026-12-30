// The pressure field round the aircraft, as four things the eye can tell apart
// See docs/design/wing-vapor.md

// How hard a canard is loaded against the wing, area for area, and a
// tailplane: a canard lifts, and is usually set to stall before the wing; a
// tailplane trims, and carries a few per cent
/** @internal */
export const CANARD_LOADING = 1.2;

/** @internal */
export const TAIL_LOADING = 0.15;

// How lopsided a roll or a sideslip may make the loading, at the tip, and
// what any one station's loading is held within
/** @internal */
export const MAX_BIAS = 0.7;

/** @internal */
export const SIDE_LOADING: [number, number] = [0.2, 1.8];

// The least deficit the bounds follow the field out to
/** @internal */
export const BOUND_FLOOR = 0.003;

// The most of the lift a second surface is given
/** @internal */
export const MAX_SECOND_SHARE = 0.4;

// The tip vortex's eddy viscosity over its circulation (Squire, Owen). What
// spreads its core, and so what ends the trail
/** @internal */
export const VORTEX_EDDY_VISCOSITY = 2e-4;

// How far behind the wing the sheet takes to roll up into the tip vortices,
// over the span: 0.28 AR / C_L for an elliptic wing (Spreiter and Sacks), held
// within these
/** @internal */
export const ROLLUP_COEFFICIENT = 0.28;

/** @internal */
export const ROLLUP_SPANS: [number, number] = [0.5, 4];

// The tip vortex as it leaves the trailing edge: a thin core holding a share of
// what it will once the sheet has rolled up, so the trail starts as a thread
// and swells
/** @internal */
export const TIP_START_CORE = 0.05;

/** @internal */
export const TIP_START_SHARE = 0.4;

// The longest a trail is drawn, in metres
/** @internal */
export const MAX_TRAIL_METERS = 400;

// How high the leading-edge vortex rides over the wing, as a share of the
// local semispan, per unit sine of the angle of attack
/** @internal */
export const LEADING_EDGE_VORTEX_HEIGHT = 0.7;

// How deep the leading-edge vortex's well is, as a pressure coefficient over the
// root of the attached lift times the vortices', and the fastest it runs
// locally. Both from the pressures measured on AGARD-B's wing
/** @internal */
export const EDGE_SUCTION = 17;

/** @internal */
export const EDGE_LOCAL_MACH = 2;

// The tangent of the angle of attack over that of the wing's half angle at the
// apex where it is as wide as it gets: AGARD-B's at 10 degrees
/** @internal */
export const EDGE_ROLLED = 0.3;

// No stretch of it is deeper than this, wherever an edge kinks
/** @internal */
export const EDGE_MOST_DEFICIT = 0.85;

// The upper surface's height under the vortex, in thickness times chord: a
// biconvex section's at a quarter of its chord, where the core lies
/** @internal */
export const EDGE_SURFACE = 0.375;

// How quickly a burst core swells, as a share of the edge's length, and by
// how much: a burst vortex is fatter, and its well less than half as deep
/** @internal */
export const BURST_LENGTH = 0.08;

/** @internal */
export const BURST_SWELL = 0.3;

// How much of its strength it loses there, swelling included
/** @internal */
export const BURST_LOSS = 0.45;

// How much of what condenses it must make by itself for a ray to slow down for
// it: over the wing and at the tips, the rest of the field makes up the rest
/** @internal */
export const EDGE_SHARE = 0.5;

/** @internal */
export const DEGREE = Math.PI / 180;

// How long a micron droplet takes to evaporate behind a shock, in seconds:
// r² ρ_w / 2 D ρ_v (1 - S), with the air the shock warms well short of
// saturation. It goes as the radius squared
/** @internal */
export const EVAPORATION_SECONDS = 0.003;

/** @internal */
export const REFERENCE_DROPLET_METERS = 1e-6;

// The fastest a transonic pocket runs locally, its shock separating the flow
// past it
/** @internal */
export const MAX_LOCAL_MACH = 1.4;

// How far out from the body the wing's field builds up, as a share of the
// semispan: the body's own flow, not the wing's, is what the root sits in
/** @internal */
export const ROOT_FADE = 0.12;

// How much wider that fade grows per metre up off the surface: the sheet's
// inboard edge leans and softens with height, instead of standing as a wall
/** @internal */
export const ROOT_BLUR = 1;

// The leading edge's radius, as a share of the chord: what keeps thin-airfoil
// theory's suction peak finite
/** @internal */
export const NOSE_RADIUS = 0.03;

// How far back from the nose a wing's field reaches its full height, in chords
/** @internal */
export const NOSE_REACH = 0.3;

// How high a wing's pressure field reaches, in chords, at low speed. The
// Prandtl–Glauert stretch carries it higher, 1/β, as Mach one nears
/** @internal */
export const WING_FIELD_HEIGHT = 0.1;

// The least β the wing's height stretch uses: a pocket stays a pocket
/** @internal */
export const WING_HEIGHT_MIN_BETA = 0.4;

// How far past the subsonic sonic point a shock is pushed back, at the
// most, as Mach one nears: transonic shocks march aft with speed
/** @internal */
export const SHOCK_TRAVEL = 0.85;

// The shock's thickness, in chords, for the edge to be hard but not aliased
/** @internal */
export const SHOCK_WIDTH = 0.015;

// How strong a slender body's suction is, against (R/L)² ln(L/R)
/** @internal */
export const CONE_STRENGTH = 4;

// How far out a body's field reaches, in body lengths over β
/** @internal */
export const CONE_REACH = 0.25;

// Where the body's suction peaks, as a share of its length: the shoulder. Then
// where the shock ending its pocket stands at Mach one, and how far back it
// leans per body length out
/** @internal */
export const CONE_SHOCK_SUBSONIC = 0.55;

/** @internal */
export const CONE_SHOCK_SONIC = 0.92;

// And past Mach one, where it has reached the tail
/** @internal */
export const CONE_SHOCK_SUPERSONIC = 0.98;

// The Mach numbers over which a supersonic body's vapour fades out: the cone is
// filmed within a few hundredths of Mach one, and gone by about 1.15
/** @internal */
export const SUPERSONIC_FADE: [number, number] = [1.03, 1.15];

/** @internal */
export const CONE_SHOCK_LEAN = 0.08;

// How far past its critical Mach number a body's pocket takes to grow from
// nothing to the whole transonic expansion
/** @internal */
export const POCKET_GROWTH = 0.03;

// How long the body's flow takes to recompress behind its shoulder with no
// shock to do it, as a share of its length; and how thin the shock that ends
// a pocket is
/** @internal */
export const CONE_RECOMPRESSION = 0.3;

/** @internal */
export const CONE_SHOCK_THICKNESS = 0.01;

// How long the pocket ahead of the cone's shock is, as a share of the body
/** @internal */
export const CONE_POCKET_LENGTH = 0.45;

// Where along the chord the wing's strongest suction is looked for: crowded
// at the nose, where the peak is, and where a shock's rooftop starts
/** @internal */
export const BOUND_CHORD = [0, 0.02, 0.05, 0.1, 0.2, 0.35, 0.5, 0.7, 0.9];
