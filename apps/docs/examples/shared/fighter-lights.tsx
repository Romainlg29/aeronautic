import {
  AntiCollisionLight,
  LandingLight,
  NavigationLight,
} from "@aeronautic/lights/react";
import type { FC } from "react";
import type { FighterNodes } from "./fighter";

/** Which of its lights are on. */
export type LightSwitches = {
  navigation: boolean;
  antiCollision: boolean;
  landing: boolean;
  taxi: boolean;
};

export const ALL_LIGHTS_ON: LightSwitches = {
  navigation: true,
  antiCollision: true,
  landing: true,
  taxi: true,
};

/**
 * The fighter's lights, on the anchors the model gives each. The landing and
 * taxi lights are on the nose gear's leg, and point along their anchors' -Z.
 */
export const FighterLights: FC<{
  nodes: FighterNodes;
  switches?: LightSwitches;
}> = ({ nodes, switches = ALL_LIGHTS_ON }) => {
  const { navigation, antiCollision, landing, taxi } = switches;
  const anchor = (name: string) => nodes[`LIGHT_${name}_Anchor`];

  return (
    <>
      <NavigationLight side="left" target={anchor("Nav_L")} on={navigation} />
      <NavigationLight side="right" target={anchor("Nav_R")} on={navigation} />
      <NavigationLight
        side="aft"
        target={anchor("Nav_Tail_C")}
        on={navigation}
      />
      <AntiCollisionLight
        color="white"
        target={anchor("Strobe_Top_C")}
        on={antiCollision}
      />
      <AntiCollisionLight
        color="red"
        phaseSeconds={0.5}
        target={anchor("Strobe_Bottom_C")}
        on={antiCollision}
      />
      <LandingLight
        lamp="landing"
        onGear
        target={anchor("Landing_C")}
        on={landing}
      />
      <LandingLight lamp="taxi" onGear target={anchor("Taxi_C")} on={taxi} />
    </>
  );
};
