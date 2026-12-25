# Roadmap

What's planned after `@aeronautic/countermeasures`' flares, in the same spirit as the rest:
each effect worked out from the physics and from measured data, its dials
physical quantities in SI units, never a look tuned by eye. A package lands
when it can say where every number comes from.

`@aeronautic/damage`, the explosions and the damage smoke, is the exception:
it is stylized on purpose, and says so.

Nothing here has a date. Ideas, data sources and pull requests are welcome:
open an issue to discuss one before starting, as
[CONTRIBUTING.md](CONTRIBUTING.md) asks.

## `@aeronautic/countermeasures`

The flares, their smoke, chaff and the programs are out, in 0.1. Still to come:

- **The smoke, lit fully**: its own shadow and light scattered more than
  once, as the contrails' plume has, and measured optics for an MTV
  flare's smoke in place of the estimates.
- **The flame in the airstream, measured**: the dimming, the trail and
  the ignition delay are estimates for now; measured data on an MTV flare's
  intensity against airspeed and altitude would replace them.

## `@aeronautic/rotor`

What is still to come, after its downwash, dust, spray, vortices and blades:

- **Two rotors at once**: a tiltrotor's or a tandem's outwashes meet between
  them in a fountain. Each `<Rotor>` lifts its own dust today.
- **The ground's shape**: the outwash runs over a flat one, at one height.

## Under consideration

- **Shockwaves**: the shock pattern off an aircraft past Mach one, seen
  through the refraction of the density step (Schlieren) and in the
  condensation it can trigger.
