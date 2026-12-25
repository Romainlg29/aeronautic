import { degreesToRadians } from "@aeronautic/core";
import type { HudSettings, HudSituation } from "@aeronautic/hud";
import {
  HudAirspeed,
  HudAltitude,
  HudAngleOfAttack,
  HudBank,
  HudBoresight,
  HudDefaults,
  HudFlightPathMarker,
  HudHeading,
  HudPitchLadder,
  HudReadout,
  HudText,
} from "@aeronautic/hud/react";
import type { ReactNode } from "react";

export type LookName = "fighter" | "airliner" | "bare" | "round";

/** A HUD, by what it is set to and what it shows. */
type Look = {
  label: string;
  settings: HudSettings;
  symbols: ReactNode;

  /** Whether its pane is a disc */
  isRound?: boolean;
};

const AMBER = [0.56, 0.43] as const;
const RED = [0.66, 0.32] as const;

const isLow = ({ flight, climbRadians }: HudSituation) =>
  flight.altitudeMeters < 300 && climbRadians < 0;

const Fighter = <HudDefaults />;

/** The defaults with some changed: each takes the place of its namesake. */
const Airliner = (
  <>
    <HudDefaults />
    <HudBoresight shape="waterline" sizeRadians={0.018} />
    <HudPitchLadder
      gapRadians={0.018}
      endRadians={0.05}
      horizonRadians={0.118}
      dashes={3}
      labels="left"
    />
    <HudFlightPathMarker radiusRadians={0.006} wingRadians={0.02} />
    <HudBank
      side="top"
      radiusRadians={0.125}
      mostRadians={degreesToRadians(35)}
      position={[0, 0.02]}
    />
    <HudHeading position={[0, -0.155]} side="below" />
    <HudReadout name="peakLoadFactor" visible={false} />
    <HudReadout name="loadFactor" visible={false} />
  </>
);

/** Numbers in boxes, the horizon, and a warning. */
const Bare = (
  <>
    <HudPitchLadder
      stepRadians={degreesToRadians(10)}
      labels="none"
      tipRadians={0}
      brightness={0.6}
    />
    <HudFlightPathMarker scale={1.3} lineWidthScale={1.5} />
    <HudAirspeed display="box" position={[-0.11, 0]} scale={1.2} />
    <HudAltitude display="box" position={[0.11, 0]} scale={1.2} />
    <HudHeading display="box" position={[0, 0.15]} scale={1.2} />
    <HudAngleOfAttack />
    <HudText
      text="PULL UP"
      position={[0, -0.05]}
      scale={2}
      chromaticity={RED}
      visible={isLow}
    />
  </>
);

/** Drawn in for a lens that shows a circle. */
const Round = (
  <>
    <HudBoresight />
    <HudPitchLadder scale={0.8} horizonRadians={0.1} />
    <HudFlightPathMarker />
    <HudAirspeed scale={0.8} position={[-0.095, 0]} />
    <HudAltitude scale={0.8} position={[0.095, 0]} />
    <HudHeading scale={0.8} position={[0, 0.14]} widthRadians={0.12} />
    <HudBank radiusRadians={0.16} />
  </>
);

/** What the example's HUD can look like. */
export const LOOKS: Record<LookName, Look> = {
  fighter: { label: "Fighter", settings: {}, symbols: Fighter },
  airliner: { label: "Airliner", settings: {}, symbols: Airliner },
  bare: { label: "Bare numbers", settings: {}, symbols: Bare },
  round: {
    label: "Amber, round lens",
    settings: {
      chromaticity: AMBER,
      horizontalFieldOfViewRadians: degreesToRadians(22),
      fieldCornerRadians: degreesToRadians(11),
      glassCornerMeters: 0.08,
    },
    symbols: Round,
    isRound: true,
  },
};
