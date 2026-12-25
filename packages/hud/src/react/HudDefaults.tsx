import { type FC, useLayoutEffect } from "react";
import { defaultHudSymbols } from "../symbols/defaultSymbols";
import { useParentHud } from "./hudStore";

/**
 * What a `<Hud>` shows when it is given no children: a fighter's symbols, for
 * flying rather than aiming. Put your own beside it: one of the same kind, or
 * the same `name`, takes the place of its.
 * @returns Nothing: its `<Hud>` draws them
 * @example
 * ```tsx
 * import { Hud, HudBank, HudDefaults, HudReadout } from "@aeronautic/hud/react";
 *
 * // Its bank left out, its Mach number moved, and the climb added
 * export const Changed = () => (
 *   <Hud>
 *     <HudDefaults />
 *     <HudBank visible={false} />
 *     <HudReadout name="mach" position={[0.125, -0.112]} />
 *     <HudReadout value={({ climbRadians }) => climbRadians * 57.3} />
 *   </Hud>
 * );
 * ```
 */
export const HudDefaults: FC = () => {
  const hud = useParentHud("HudDefaults");

  useLayoutEffect(() => {
    const mounted = defaultHudSymbols().map((symbol) => hud.addSymbol(symbol));

    return () => mounted.forEach((symbol) => symbol.remove());
  }, [hud]);

  return null;
};
