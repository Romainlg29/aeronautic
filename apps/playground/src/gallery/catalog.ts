/** An example of the docs, as the sidebar lists it. */
export type CatalogEntry = {
  /** Its file's name, and its `?example=` */
  name: string;
  title: string;
  description: string;

  /** A short word after the title */
  hint?: string;
};

type CatalogGroup = { title: string; entries: readonly CatalogEntry[] };

/** The sidebar's groups, in reading order. */
export const CATALOG: readonly CatalogGroup[] = [
  {
    title: "Start here",
    entries: [
      {
        name: "one-flight",
        title: "One flight",
        description:
          "Sliders write one flight. The control surfaces, the nozzles, the plumes and the vapor all read it.",
      },
    ],
  },
  {
    title: "Under a real sky",
    entries: [
      {
        name: "over-yokohama",
        title: "Over Yokohama",
        hint: "W A S D",
        description:
          "Fly the fighter in a whole earthkit world: terrain, the city in 3D Tiles, waves, clouds and weather. W A S D for the stick, R and F for the throttle.",
      },
      {
        name: "atmosphere-plume",
        title: "Plume",
        hint: "earthkit",
        description:
          "An engine at full reheat in the sky's own light units. Drop the sun and the camera opens up for the same flame.",
      },
      {
        name: "atmosphere-vapor",
        title: "Vapor",
        hint: "earthkit",
        description:
          "A hard pull in humid air. The vapor scatters the sunlight and the skylight there are at its altitude.",
      },
      {
        name: "atmosphere-contrails",
        title: "Contrails",
        hint: "earthkit",
        description:
          "Trails that redden and dim with the sun, under the sky of the altitude they are flown at.",
      },
      {
        name: "atmosphere-lights",
        title: "Lights at dusk",
        hint: "earthkit",
        description:
          "On the approach in civil twilight, gear down. Raise the sun and the lights fade into the day.",
      },
      {
        name: "atmosphere-countermeasures",
        title: "Flares and chaff",
        hint: "earthkit",
        description:
          "Chaff glitters in the sun three kilometres up, and flares light the dusk once it has set.",
      },
    ],
  },
  {
    title: "Jets and rockets",
    entries: [
      {
        name: "basic-jet",
        title: "Basic jet",
        description: "One engine and its throttle: the smallest whole scene.",
      },
      {
        name: "presets-gallery",
        title: "Presets",
        description: "The seven built-in looks, each at its own size.",
      },
      {
        name: "on-a-model",
        title: "On a model",
        description: "Two plumes on nodes of a model, placed with a target.",
      },
      {
        name: "burner-light",
        title: "The burners' light",
        description:
          "Low over the sea at night, the burners light the tail and the water under them.",
      },
      {
        name: "nozzle-shapes",
        title: "Nozzle shapes",
        description:
          "Round, oval, flat and lobed exits on one engine, how they are rolled, and how long the shape lasts.",
      },
      {
        name: "throttle-ref",
        title: "Throttle and aim",
        hint: "refs",
        description: "A nozzle spooled and vectored through its handle.",
      },
      {
        name: "altitude-sweep",
        title: "Altitude",
        description:
          "Up to 11 km and back: the shock diamonds stretch as the air thins.",
      },
      {
        name: "rocket-mix",
        title: "Rocket mixture",
        description:
          "A kerosene and oxygen engine, and the ratio between the two.",
      },
    ],
  },
  {
    title: "Vapor and trails",
    entries: [
      {
        name: "wing-vapor",
        title: "Wing vapor",
        description:
          "Tip and leading-edge vortices, vapor over the wing, and the cone near the speed of sound.",
      },
      {
        name: "any-shape",
        title: "Any aircraft",
        description:
          "Shapes measured from six sides, and the vapor that follows from each.",
      },
      {
        name: "contrails",
        title: "Contrails",
        description: "Trails at cruise, on a day that you set.",
      },
      {
        name: "missile-smoke",
        title: "Missile smoke",
        description:
          "Launch missiles past the camera. What each burns, and how high, sets the smoke it leaves.",
      },
    ],
  },
  {
    title: "Rotors",
    entries: [
      {
        name: "rotor",
        title: "Helicopter rotor",
        description:
          "A hover over dust, sand, snow or the sea: what the downwash lifts, the tips' vortices, and the blades through a shutter.",
      },
    ],
  },
  {
    title: "Lights and decoys",
    entries: [
      {
        name: "lights",
        title: "Aircraft lights",
        description: "On the apron at night, every light on.",
      },
      {
        name: "countermeasures",
        title: "Flares at night",
        description: "Flares and chaff let go in the dark.",
      },
      {
        name: "chaff-in-the-sun",
        title: "Chaff in the sun",
        description:
          "Chaff at 250 m/s on a clear day. It flashes at the sun's reflection.",
      },
      {
        name: "countermeasures-altitude",
        title: "Flares by altitude",
        description:
          "Sea level to 15 km: thinner air burns, slows and drops them differently.",
      },
      {
        name: "signatures",
        title: "Radar, infrared and the eye",
        description:
          "How far away the fighter is found, from every side. Orbit to look as the radar and the seeker do.",
      },
      {
        name: "gunfire",
        title: "Gun fire",
        description: "Muzzle flash, tracers and smoke, at dusk.",
      },
      {
        name: "bullet-impacts",
        title: "Bullet impacts",
        description:
          "Rounds into soil, water and metal: dust, splashes and sparks. Click anywhere to put one in.",
      },
    ],
  },
  {
    title: "Sound",
    entries: [
      {
        name: "engine-sound",
        title: "Engine sound",
        hint: "sound on",
        description:
          "The fighter flying past, or alongside. Its sound comes late, from where it was, and falls in pitch as it goes by.",
      },
      {
        name: "helicopter-sound",
        title: "Helicopter sound",
        hint: "sound on",
        description:
          "Two rotors flying past, or alongside: the beat of the blades and the rush of the air off them.",
      },
    ],
  },
  {
    title: "Explosions and damage",
    entries: [
      {
        name: "explosions",
        title: "Explosions",
        description:
          "A flash, a fireball and the smoke it leaves, stylized. Slow the time down to see each part.",
      },
      {
        name: "battle-damage",
        title: "Battle damage",
        description:
          "The fighter trailing smoke and fire from an engine, and smoke from a wing.",
      },
      {
        name: "hit-map",
        title: "What is hit",
        description:
          "Click the fighter to shoot it: which part is hit and what is behind it, and what a burst's fragments reach.",
      },
    ],
  },
  {
    title: "Flying it",
    entries: [
      {
        name: "landing",
        title: "Landing",
        description:
          "Tire smoke at the touchdown on a dry runway, and sheets of spray on a wet one.",
      },
      {
        name: "the-controls",
        title: "Moving parts",
        description:
          "Every moving part on a slider: the surfaces, the gear and the canopy.",
      },
      {
        name: "thrust-vectoring",
        title: "Thrust vectoring",
        description:
          "Nozzles that turn with the stick and the pedals, and their plumes with them.",
      },
      {
        name: "camera-shake",
        title: "Camera shake",
        description:
          "From the pilot's seat: rough air, a pull into the buffet, a touchdown and a blast.",
      },
      {
        name: "fly-the-fighter",
        title: "Fly the fighter",
        hint: "W A S D",
        description:
          "Flown by its own wing and engines, in a worker. Drag the stick, or use the keys.",
      },
      {
        name: "take-off-and-land",
        title: "Take off and land",
        hint: "W A S D",
        description:
          "On its own wheels: roll, brake, lift off, and leave smoke where it touches down.",
      },
      {
        name: "fly-a-propeller-aircraft",
        title: "Fly a propeller aircraft",
        hint: "W A S D",
        description:
          "A four-seater pulled by its propeller: open the throttle and take off.",
      },
      {
        name: "fly-a-helicopter",
        title: "Fly a helicopter",
        hint: "W A S D",
        description:
          "Raise the lever to lift off, turn on the pedals, and tilt it to fly away.",
      },
      {
        name: "cockpit-hud",
        title: "Cockpit HUD",
        hint: "W A S D",
        description:
          "From the pilot's seat, flown by its head-up display. Drag to look round.",
      },
    ],
  },
];

/** What the bare address opens. */
const FIRST_ENTRY = CATALOG[0].entries[0];

const entries = new Map(
  CATALOG.flatMap((group) => group.entries).map((entry) => [entry.name, entry]),
);

/**
 * The example an address opens.
 * @param search The address's query
 * @returns Its entry, or the first one when there is none by that name
 */
export const entryAt = (search: string): CatalogEntry =>
  entries.get(new URLSearchParams(search).get("example") ?? "") ?? FIRST_ENTRY;

/** An entry's address. */
export const entryHref = ({ name }: CatalogEntry) =>
  `${import.meta.env.BASE_URL}?example=${name}`;
