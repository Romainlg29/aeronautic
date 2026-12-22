"use client";

import { Flight } from "@aeronautic/core";
import { FlightProvider, useInstance } from "@aeronautic/core/react";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { Moon, Mountain, Sun, Waves } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { type FC, useCallback, useState } from "react";
import { appName, playgroundUrl } from "@/lib/shared";
import { AIR, type Level, type Sky, START_THROTTLE } from "./flight-plan";
import { Legend } from "./legend";
import { usePilot } from "./pilot";
import { Readout } from "./readout";
import { useIdle } from "./use-idle";

// Browser only: three/webgpu has nothing to render on the server
const FlightScene = dynamic(() => import("./flight-scene"), { ssr: false });

/** Gear up, well into reheat. */
const START = { ...AIR, throttle: START_THROTTLE, gear: 0 };

/** Keys the page takes don't scroll it or reach the browser. */
const HOTKEYS = { hotkey: { preventDefault: true } };

/** The words over the sky, and the way into the docs. */
const Title: FC = () => (
  <>
    <p className="hero-eyebrow">{appName}</p>
    <h1 className="hero-title">Aircraft effects, straight from the physics.</h1>
    <p className="hero-text">
      Afterburners, wing vapour, contrails, lights, flares and a flight model
      for three.js and React Three Fiber, raymarched in TSL on WebGPU and driven
      by one shared flight.
    </p>
    <div className="hero-actions">
      <Link
        href="/docs/afterburner/start/quick-start/"
        className="hero-button hero-button-primary"
      >
        Get started
      </Link>
      <Link
        href="/docs/afterburner/examples/basic-jet/"
        className="hero-button"
      >
        Examples
      </Link>
      {/* A plain <a>: the playground is its own app, not a Next route */}
      <a href={playgroundUrl} className="hero-button">
        Playground
      </a>
    </div>
  </>
);

type ConditionsProps = {
  sky: Sky;
  level: Level;
  onSky: (sky: Sky) => void;
  onLevel: (level: Level) => void;
};

/** Night or day, and low or high: down low no contrail forms. */
const Conditions: FC<ConditionsProps> = ({ sky, level, onSky, onLevel }) => {
  const isDay = sky === "day";
  const isLow = level === "low";

  return (
    <div className="hero-conditions">
      <button type="button" onClick={() => onSky(isDay ? "night" : "day")}>
        {isDay ? <Moon /> : <Sun />}
        {isDay ? "Night" : "Day"}
      </button>
      <button type="button" onClick={() => onLevel(isLow ? "high" : "low")}>
        {isLow ? <Mountain /> : <Waves />}
        {isLow ? "Climb to 11 km" : "Descend to the sea"}
      </button>
    </div>
  );
};

/** The first screen, inside the hotkeys' provider. */
const Screen: FC = () => {
  const [sky, setSky] = useState<Sky>("day");
  const [level, setLevel] = useState<Level>("low");
  const [isReady, setReady] = useState(false);
  const isIdle = useIdle();
  const flight = useInstance(() => new Flight(START), []);
  const pilot = usePilot();
  const onReady = useCallback(() => setReady(true), []);

  return (
    <FlightProvider flight={flight}>
      <section className="hero" data-sky={sky}>
        <div className="hero-scene" data-ready={isReady}>
          {isIdle && (
            <FlightScene
              sky={sky}
              level={level}
              flight={flight}
              pilot={pilot}
              onReady={onReady}
            />
          )}
        </div>
        <div className="hero-fade" aria-hidden />
        <Legend />
        <div className="hero-content">
          <Title />
        </div>
        <Conditions sky={sky} level={level} onSky={setSky} onLevel={setLevel} />
        <Readout />
      </section>
    </FlightProvider>
  );
};

/**
 * The landing's first screen, and its only one: the title over the docs'
 * fighter, flown from the keyboard with every library on it.
 */
export const Hero: FC = () => (
  <HotkeysProvider defaultOptions={HOTKEYS}>
    <Screen />
  </HotkeysProvider>
);
