import { resolve_afterburner_params } from "@aeronautic/afterburner";
import { find_surfaces } from "@aeronautic/controls";
import { ControlSurfaces } from "@aeronautic/controls/react";
import { Flight } from "@aeronautic/core";
import {
  FlightProvider,
  useFlight,
  useFrameOrder,
} from "@aeronautic/core/react";
import {
  build_aircraft,
  measure_shape,
  type PilotInput,
  type Placed,
} from "@aeronautic/flight-model";
import {
  FlightModel,
  type FlightModelHandle,
} from "@aeronautic/flight-model/react";
import { WingVapor } from "@aeronautic/wing-vapor/react";
import { useFrame, useThree } from "@react-three/fiber";
import {
  type FC,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { type GridHelper, Object3D, Vector3 } from "three";
import { airframe_only, Exhaust, useFighter } from "./fighter";
import { Stage } from "./stage";

// The fighter, flown: its wing, fins and control surfaces measured off the
// model, its thrust from the same engine its plumes are drawn from, stepped in
// a worker. Everything on it reads the flight the model writes

const DEG = Math.PI / 180;

// The engine the plumes draw, sized as the exit modelled
const ENGINE = resolve_afterburner_params({ nozzleRadiusM: 0.29 });

const STARTS = {
  "Low and fast": {
    position: [0, 1500, 0],
    airspeedMPerS: 220,
    throttle: 0.8,
  },
  "Slow, nose high": {
    position: [0, 1500, 0],
    airspeedMPerS: 70,
    pitchDeg: 15,
    throttle: 1.1,
  },
  "Mach 1.6": {
    position: [0, 11_000, 0],
    airspeedMPerS: 472,
    throttle: 1.1,
  },
} satisfies Record<string, Placed>;

type StartName = keyof typeof STARTS;

const make_worker = () =>
  new Worker(new URL("./flight.worker.ts", import.meta.url), {
    type: "module",
  });

/**
 * The fighter, flying itself, and the camera that keeps up with it.
 * @param props What the pilot does, where it starts, and its nozzles
 * @returns The aircraft and the ground's grid
 */
const Fighter: FC<{
  pilot: RefObject<Partial<PilotInput>>;
  model: RefObject<FlightModelHandle | null>;
  start: StartName;
  vectoring: boolean;
}> = ({ pilot, model, start, vectoring }) => {
  const { scene, animations } = useFighter();
  const [body] = useState(() => new Object3D());
  const grid = useRef<GridHelper>(null);
  const seen = useRef<Vector3 | null>(null);
  const controls = useThree((state) => state.controls) as unknown as {
    target: Vector3;
    update: () => void;
  } | null;

  // Before the surfaces are driven: measured as the model rests
  const shape = useMemo(
    () =>
      measure_shape(scene, {
        filter: airframe_only,
        surfaces: find_surfaces(scene),
      }),
    [scene],
  );

  const aircraft = useMemo(
    () =>
      build_aircraft(shape, {
        massKg: 20_000,
        engines: ([-0.75, 0.75] as const).map((x) => ({
          settings: ENGINE,
          at: [x, 0.05, 7] as const,
          // The gimbal's own limits, as the model gives them
          vectoring: vectoring
            ? { pitchRad: 4 * DEG, yawRad: 9.5 * DEG }
            : undefined,
        })),
      }),
    [shape, vectoring],
  );

  // After the aircraft has flown, before what is drawn round it
  const order = useFrameOrder(-1);

  useFrame(({ camera }) => {
    if (!model.current) return;

    // Where this frame has it, flown before this runs
    model.current.pose(body);

    const at = body.position;

    // Into the ground: up again
    if (at.y < 30) model.current.place(STARTS[start]);

    // The camera goes with it, wherever the pointer has turned it to
    if (seen.current && controls) {
      camera.position.add(at).sub(seen.current);
      controls.target.copy(at);
      controls.update();
    }

    (seen.current ??= new Vector3()).copy(at);

    // Squares of 500 m, always under it
    grid.current?.position.set(
      Math.round(at.x / 500) * 500,
      0,
      Math.round(at.z / 500) * 500,
    );
  }, order);

  return (
    <>
      <FlightModel
        key={start}
        ref={model}
        aircraft={aircraft}
        initial={STARTS[start]}
        input={() => pilot.current}
        worker={make_worker}
      >
        <primitive object={scene} />
        <ControlSurfaces
          object={scene}
          animations={animations}
          engine={{ vectoring }}
          exhaust={<Exhaust />}
        />
        <WingVapor measured={shape.wing} />
      </FlightModel>
      <gridHelper ref={grid} args={[60_000, 120, "#4f74a3", "#4f74a3"]} />
    </>
  );
};

/**
 * What it is doing, and what is turning it.
 * @param props The simulation
 * @returns The readout
 */
const Readout: FC<{ model: RefObject<FlightModelHandle | null> }> = ({
  model,
}) => {
  const line = useRef<HTMLSpanElement>(null);
  const mach = useFlight((f) => f.mach.toFixed(2), { hz: 10 });
  const altitude = useFlight((f) => Math.round(f.altitudeM / 10) * 10, {
    hz: 10,
  });
  const load = useFlight((f) => f.loadFactor.toFixed(1), { hz: 10 });
  const alpha = useFlight((f) => (f.angleOfAttackRad / DEG).toFixed(0), {
    hz: 10,
  });

  useEffect(() => {
    const timer = setInterval(() => {
      const flying = model.current;

      if (!flying || !line.current) return;

      const kn = (name: "lift" | "drag" | "thrust") =>
        `${name} ${Math.round(flying.read(name) / 1000)} kN`;
      const nozzles = flying.moments().nozzles[0] / 1000;

      line.current.textContent = `${kn("lift")} · ${kn("drag")} · ${kn("thrust")} · nozzles ${Math.round(nozzles)} kN m nose up`;
    }, 100);

    return () => clearInterval(timer);
  }, [model]);

  return (
    <span className="example-note">
      Mach {mach} · {altitude} m · {load} g · {alpha}° angle of attack
      <br />
      <span ref={line} />
    </span>
  );
};

// What each key pushes, and which way
const KEYS: Record<string, ["pitch" | "roll" | "yaw", number]> = {
  s: ["pitch", 1],
  w: ["pitch", -1],
  d: ["roll", 1],
  a: ["roll", -1],
  e: ["yaw", 1],
  q: ["yaw", -1],
};

/**
 * The stick: dragged, or W A S D and Q E once it has the focus. It centres
 * when it is let go.
 * @param props Where to write what the pilot does
 * @returns The stick
 */
const Stick: FC<{ pilot: RefObject<Partial<PilotInput>> }> = ({ pilot }) => {
  const knob = useRef<HTMLDivElement>(null);

  const push = (input: Partial<PilotInput>) => {
    Object.assign(pilot.current, input);

    const { roll = 0, pitch = 0 } = pilot.current;

    if (knob.current)
      knob.current.style.transform = `translate(${roll * 36}px, ${pitch * 36}px)`;
  };

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;

    const box = event.currentTarget.getBoundingClientRect();
    const share = (at: number, from: number, size: number) =>
      Math.max(-1, Math.min(1, ((at - from) / size) * 2 - 1));

    push({
      roll: share(event.clientX, box.left, box.width),
      // Pulled down is pulled back: nose up
      pitch: share(event.clientY, box.top, box.height),
    });
  };

  const key = (event: KeyboardEvent, down: boolean) => {
    const bound = KEYS[event.key.toLowerCase()];

    if (!bound || event.ctrlKey || event.metaKey || event.altKey) return;

    event.preventDefault();
    push({ [bound[0]]: down ? bound[1] : 0 });
  };

  const centre = () => push({ roll: 0, pitch: 0, yaw: 0 });

  return (
    <div
      role="application"
      aria-label="Stick: drag it, or W A S D for pitch and roll, Q E for the pedals"
      tabIndex={0}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        drag(event);
      }}
      onPointerMove={drag}
      onPointerUp={centre}
      onPointerCancel={centre}
      onKeyDown={(event) => key(event, true)}
      onKeyUp={(event) => key(event, false)}
      onBlur={centre}
      style={{
        alignSelf: "center",
        display: "grid",
        placeItems: "center",
        width: 104,
        height: 104,
        borderRadius: "50%",
        border: "1px solid rgb(255 255 255 / 0.25)",
        cursor: "grab",
        touchAction: "none",
      }}
    >
      <div
        ref={knob}
        style={{
          width: 26,
          height: 26,
          borderRadius: "50%",
          background: "#f59e42",
          pointerEvents: "none",
        }}
      />
    </div>
  );
};

/**
 * The fighter, to fly.
 * @returns The example
 */
export const FlyTheFighter: FC = () => {
  const [flight] = useState(() => new Flight({ relativeHumidity: 0.85 }));
  const pilot = useRef<Partial<PilotInput>>({});
  const model = useRef<FlightModelHandle>(null);
  const [start, set_start] = useState<StartName>("Low and fast");
  const [throttle, set_throttle] = useState(STARTS["Low and fast"].throttle);
  const [vectoring, set_vectoring] = useState(true);

  const throttle_to = (value: number) => {
    set_throttle(value);
    pilot.current.throttle = value;
  };

  return (
    <FlightProvider flight={flight}>
      <Stage
        camera={[-14, 1507, 24]}
        target={[0, 1500, 0]}
        floor={null}
        reflections
        daylight
        overlay={
          <>
            <div className="example-controls">
              <label>
                start
                <select
                  value={start}
                  onChange={(event) => {
                    const next = event.target.value as StartName;

                    set_start(next);
                    throttle_to(STARTS[next].throttle);
                  }}
                >
                  {Object.keys(STARTS).map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <label>
                throttle
                <input
                  type="range"
                  min={0}
                  max={1.1}
                  step={0.01}
                  value={throttle}
                  onChange={(event) => throttle_to(event.target.valueAsNumber)}
                />
              </label>
              <label>
                thrust vectoring
                <input
                  type="checkbox"
                  checked={vectoring}
                  onChange={(event) => set_vectoring(event.target.checked)}
                />
              </label>
              <Stick pilot={pilot} />
            </div>
            <Readout model={model} />
          </>
        }
      >
        <FlightProvider flight={flight}>
          <Fighter
            pilot={pilot}
            model={model}
            start={start}
            vectoring={vectoring}
          />
        </FlightProvider>
      </Stage>
    </FlightProvider>
  );
};

export default FlyTheFighter;
