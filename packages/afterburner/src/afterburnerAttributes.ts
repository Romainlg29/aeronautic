/**
 * The names of the per instance attributes the material reads.
 * The batch writes these; a custom geometry can too.
 */
export const AFTERBURNER_ATTRIBUTES = {
  // xyz: the nozzle exit, from the mesh's own origin, w: the throttle
  place: "afterburner_place",

  // The nozzle's frame into the mesh's, the plume running along +X
  rotation: "afterburner_rotation",

  // nozzle radius in metres, exit Mach, pressure ratio, seed
  shape: "afterburner_shape",

  // exit temperature, dry temperature, gamma, molar mass
  thermo: "afterburner_thermo",

  // soot per metre, soot survival, particles per metre, particle albedo
  optics: "afterburner_optics",

  // rgb: the band emission's colour, a: its strength
  band: "afterburner_band",

  // turbulence, meander, refraction in metres, afterburning in kelvin
  motion: "afterburner_motion",

  // The exit's outline: aspect, squareness, roll in radians, and how long it
  // lasts in potential core lengths
  outline: "afterburner_outline",

  // What `nozzleOutlineFit` makes of it: its area scale and its reach
  outlineFit: "afterburner_outline_fit",
} as const;
