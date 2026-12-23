import {
  type MouseEvent,
  type PointerEvent,
  type RefObject,
  useRef,
  useState,
} from "react";
import { sidebarMemory } from "./sidebarMemory";

/** Where the phone's sheet rests, lowest first. Their heights are in gallery.css. */
const STOPS = ["peek", "half", "full"] as const;

export type SheetStop = (typeof STOPS)[number];

/** How far a finger moves before it drags rather than taps. */
const DRAG_PIXELS = 6;

/** How long the sheet would carry on at the finger's speed when it is let go. */
const GLIDE_MILLISECONDS = 160;

type Drag = {
  startY: number;
  startHeight: number;
  lastY: number;
  lastTime: number;

  /** Pixels per millisecond, upwards */
  speed: number;
  moved: boolean;
};

/** The heights of the stops in this window, as gallery.css has them. */
const heightOf = (card: HTMLElement, stop: SheetStop) => {
  const value = getComputedStyle(card).getPropertyValue(`--sheet-${stop}`);
  const number = Number.parseFloat(value);

  return value.trim().endsWith("px")
    ? number
    : (number / 100) * (card.parentElement?.clientHeight ?? innerHeight);
};

const nearestStop = (card: HTMLElement, height: number): SheetStop => {
  const distance = (stop: SheetStop) => Math.abs(heightOf(card, stop) - height);

  return STOPS.reduce((best, stop) =>
    distance(stop) < distance(best) ? stop : best,
  );
};

/** Puts the sheet's edge under the finger, and notes how fast it goes. */
const follow = (
  card: HTMLElement,
  held: Drag,
  { clientY, timeStamp }: PointerEvent,
) => {
  const height = held.startHeight + held.startY - clientY;
  const lowest = heightOf(card, "peek");
  const highest = heightOf(card, "full");

  held.speed = (held.lastY - clientY) / Math.max(timeStamp - held.lastTime, 1);
  held.lastY = clientY;
  held.lastTime = timeStamp;
  card.style.height = `${Math.min(Math.max(height, lowest), highest)}px`;
};

/**
 * The phone's bottom sheet: dragged by its handle, it follows the finger and
 * settles at the nearest stop. Pointer events, not a scroller with
 * `pointer-events: none` round the sheet, which took no touch on an iPhone.
 * @param card The sheet, whose height is set while it is dragged
 * @returns Where it rests, how to move it, and the handle's listeners
 */
export const useSheet = (card: RefObject<HTMLElement | null>) => {
  const [stop, setStop] = useState(sidebarMemory.stop);
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);

  const settle = (next: SheetStop) => {
    sidebarMemory.stop = next;
    setStop(next);
  };

  const press = (event: PointerEvent) => {
    dragged.current = false;

    if (!card.current || !event.isPrimary) return;

    drag.current = {
      startY: event.clientY,
      startHeight: card.current.offsetHeight,
      lastY: event.clientY,
      lastTime: event.timeStamp,
      speed: 0,
      moved: false,
    };
  };

  const move = (event: PointerEvent) => {
    const { current: held } = drag;

    if (!held || !card.current) return;

    if (!held.moved) {
      if (Math.abs(held.startY - event.clientY) < DRAG_PIXELS) return;

      held.moved = true;
      dragged.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      card.current.dataset.dragging = "";
    }

    follow(card.current, held, event);
  };

  const release = () => {
    const { current: held } = drag;

    drag.current = null;

    if (!held || !held.moved || !card.current) return;

    const height = card.current.offsetHeight + held.speed * GLIDE_MILLISECONDS;

    delete card.current.dataset.dragging;
    card.current.style.height = "";
    settle(nearestStop(card.current, height));
  };

  return {
    stop,
    raise: () => settle("full"),
    step: () => settle(stop === "half" ? "full" : "half"),
    handle: {
      onPointerDown: press,
      onPointerMove: move,
      onPointerUp: release,
      onPointerCancel: release,

      // A drag that ends on a link is not a tap on it
      onClickCapture: (event: MouseEvent) => {
        if (!dragged.current) return;

        dragged.current = false;
        event.preventDefault();
        event.stopPropagation();
      },
    },
  };
};
