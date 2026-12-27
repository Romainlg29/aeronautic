import { EffectGroup, type EffectPartProps } from "@aeronautic/core/react";
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type FC,
  type Ref,
} from "react";
import type { Group } from "three";
import { defaultTires } from "../tiresOptions";
import type { Tire as TireSettings } from "../types";
import { useParentTires } from "./tiresStore";

/**
 * Props for `<Tire>`: a `<group>`'s, the `target` it is on, and the tire's.
 */
export type TireProps = EffectPartProps &
  Omit<TireSettings, "at"> & {
    /**
     * The tire as it is read every frame, for a physics engine to write
     * `isOnGround` and `loadNewtons` to without a render
     */
    ref?: Ref<TireSettings | null>;
  };

/**
 * One tire of the `<Tires>` it sits in, the group at the middle of its axle.
 * @param props Where it is, its size and its load
 * @returns The group
 * @example
 * ```tsx
 * import { Tire, Tires } from "@aeronautic/tires/react";
 *
 * export const MainGear = () => (
 *   <Tires>
 *     <Tire position={[-1.4, -1.8, 2.5]} radiusMeters={0.38} />
 *     <Tire position={[1.4, -1.8, 2.5]} radiusMeters={0.38} />
 *   </Tires>
 * );
 * ```
 */
export const Tire: FC<TireProps> = ({
  target,
  radiusMeters,
  widthMeters,
  pressurePascals,
  momentOfInertiaKilogramSquareMeters,
  loadNewtons,
  isOnGround,
  ref,
  ...groupProps
}) => {
  const tires = useParentTires("Tire");
  const group = useRef<Group>(null);
  const tire = useRef<TireSettings>(null);

  useLayoutEffect(() => {
    tire.current = { at: group.current! };

    return tires.addTire(tire.current);
  }, [tires, target]);

  // Written in place: a new size is not a new tire, and leaves its wheel turning
  useLayoutEffect(() => {
    Object.assign(tire.current!, {
      radiusMeters,
      widthMeters,
      pressurePascals,
      momentOfInertiaKilogramSquareMeters,
      loadNewtons,
      isOnGround,
    });
  }, [
    tires,
    target,
    radiusMeters,
    widthMeters,
    pressurePascals,
    momentOfInertiaKilogramSquareMeters,
    loadNewtons,
    isOnGround,
  ]);

  // No list: a new target is a new tire, and the ref is a cheap thing to set
  useImperativeHandle<TireSettings | null, TireSettings | null>(
    ref,
    () => tire.current,
  );

  return <EffectGroup ref={group} target={target} {...groupProps} />;
};

const DEFAULTS = defaultTires();

/**
 * The tires a `<Tires>` has when it is given no children: a fighter's three, its
 * wheels on y = 0. Put them beside a child of yours.
 * @returns Three `<Tire>`s
 * @example
 * ```tsx
 * import { Tires, TiresDefaults } from "@aeronautic/tires/react";
 *
 * export const WetLanding = () => (
 *   <Tires waterDepthMeters={0.003}>
 *     <TiresDefaults />
 *   </Tires>
 * );
 * ```
 */
export const TiresDefaults: FC = () =>
  DEFAULTS.map(({ at, ...tire }) => (
    <Tire
      key={String(at)}
      position={at as [number, number, number]}
      {...tire}
    />
  ));
