// The engine at idle, for what flies it and what hears it
// See docs/design/core.md

/** The share of the fan's full work at idle. @internal */
export const IDLE_WORK = 0.08;

/** The share of the dry exhaust's temperature at idle. @internal */
export const IDLE_HEAT = 0.55;

/**
 * The share of its full chamber pressure a lit rocket is throttled down to; at
 * nothing it is out.
 * @internal
 */
export const ROCKET_IDLE = 0.45;

/** J/(kmol K): over a gas's g/mol, its own constant. @internal */
export const UNIVERSAL_GAS_CONSTANT = 8314.46;
