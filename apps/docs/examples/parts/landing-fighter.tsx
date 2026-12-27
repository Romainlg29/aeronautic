import { useFrameOrder, useInstance } from "@aeronautic/core/react";
import { wheelInertia } from "@aeronautic/tires/physics";
import { Tire, Tires, type TiresHandle } from "@aeronautic/tires/react";
import { useFrame } from "@react-three/fiber";
import { type FC, type RefObject, useMemo, useRef } from "react";
import { Box3, type Camera, type Group, type Object3D, Vector3 } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { useFighter } from "../shared/fighter";
import { useOrbit } from "../shared/orbit";
import { useReadout } from "../shared/readout";
import { type LandingChoices, VIEWS } from "./landing-controls";
import { Runway } from "./runway";

/** The stage's own sun. */
const SUN_DIRECTION = [-5, 10, 5] as const;

const METERS_PER_SECOND_PER_KNOT = 1852 / 3600;
const SINK_METERS_PER_SECOND = 1.5;
const APPROACH_SECONDS = 1;
const LANDING_SECONDS = 7;

/**
 * The model's wheels are small for its 20 tonnes: they spin up as heavily as a
 * real one's, 0.76 m across.
 */
const WHEEL_INERTIA = wheelInertia(0.38, 0.25);

/** Its wheels and tires, by the nodes that hold them. */
const WHEELS = [
  "GEAR_Main_Tire_L",
  "GEAR_Main_Tire_R",
  "GEAR_Nose_Tire_C",
] as const;

/** A wheel's size, and where the ground is under it, off the model. */
const measureWheel = (tire: Object3D) => {
  const box = new Box3().setFromObject(tire);
  const size = box.getSize(new Vector3());

  return { radiusMeters: size.y / 2, widthMeters: size.x, bottom: box.min.y };
};

/** One landing after another, down to the origin and along the runway. */
class Landing {
  protected elapsedSeconds = 0;

  /** @hot */
  step(jet: Group, speedMetersPerSecond: number, deltaSeconds: number) {
    this.elapsedSeconds += Math.min(deltaSeconds, 0.1);

    const isAgain = this.elapsedSeconds > LANDING_SECONDS;

    if (isAgain) this.elapsedSeconds = 0;

    const left = APPROACH_SECONDS - this.elapsedSeconds;

    jet.position.z = left * speedMetersPerSecond;
    jet.position.y = Math.max(left, 0) * SINK_METERS_PER_SECOND;

    return isAgain;
  }
}

/** Takes the camera along, by as much as the aircraft moved. @hot */
const ride = (camera: Camera, orbit: OrbitControls | null, meters: number) => {
  camera.position.z += meters;
  orbit?.target.setZ(orbit.target.z + meters);
};

/** What the tires are doing, in words. */
const describe = ({ state, settings }: TiresHandle) => {
  if (state.tiresOnGround === 0) return "coming down";
  if (state.isHydroplaning) {
    return "hydroplaning: the water holds the tires off the runway";
  }

  return (settings.waterDepthMeters ?? 0) > 0
    ? "rolling through the water"
    : "rolling: the wheels turned within a tenth of a second";
};

/** The fighter on its wheels, landing at the origin again and again. */
export const LandingFighter: FC<{
  settings: LandingChoices;
  line: RefObject<HTMLSpanElement | null>;
}> = ({ settings, line }) => {
  const { scene, nodes } = useFighter();
  const jet = useRef<Group>(null);
  const tires = useRef<TiresHandle>(null);
  const landing = useInstance(() => new Landing(), []);
  const orbit = useOrbit();
  const order = useFrameOrder(-1);
  const { isRiding } = VIEWS[settings.view];
  const waterDepthMeters = settings.waterMillimeters / 1000;

  const wheels = useMemo(() => {
    scene.updateMatrixWorld(true);

    return WHEELS.map((name) => ({ name, ...measureWheel(nodes[name]) }));
  }, [scene, nodes]);

  useFrame(({ camera }, deltaSeconds) => {
    if (!jet.current) return;

    const before = jet.current.position.z;
    const isAgain = landing.step(
      jet.current,
      settings.knots * METERS_PER_SECOND_PER_KNOT,
      deltaSeconds,
    );

    if (isAgain) tires.current?.clear();
    if (isRiding) ride(camera, orbit, jet.current.position.z - before);
  }, order);

  useReadout(line, () => (tires.current ? describe(tires.current) : undefined));

  return (
    <>
      <Runway isWet={waterDepthMeters > 0} />
      <group ref={jet}>
        {/* Its wheels at the group's origin, whatever the model's own is */}
        <group position-y={-wheels[0].bottom}>
          <primitive object={scene} />
        </group>
        <Tires
          ref={tires}
          waterDepthMeters={waterDepthMeters}
          sunDirection={SUN_DIRECTION}
        >
          {wheels.map(({ name, radiusMeters, widthMeters }) => (
            <Tire
              key={name}
              target={nodes[name]}
              radiusMeters={radiusMeters}
              widthMeters={widthMeters}
              momentOfInertiaKilogramSquareMeters={WHEEL_INERTIA}
            />
          ))}
        </Tires>
      </group>
    </>
  );
};
