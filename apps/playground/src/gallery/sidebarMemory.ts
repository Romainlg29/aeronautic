import { type RefObject, useLayoutEffect } from "react";
import type { SheetStop } from "./useSheet";

/**
 * What the sidebar keeps from one example to the next, each mounting one of its
 * own: the filter, where the list was scrolled, whether the link just followed
 * takes the focus back, and how high the phone's sheet is.
 */
export const sidebarMemory = {
  filter: "",
  scrollTop: null as number | null,
  refocus: false,
  stop: "half" as SheetStop,
};

const GAP_PIXELS = 8;

/** Focuses a link, and scrolls the list alone: `scrollIntoView` moves the phone's sheet too. */
const focusInList = (list: HTMLElement, link: HTMLElement) => {
  const top = link.offsetTop - list.offsetTop;
  const bottom = top + link.offsetHeight;

  link.focus({ preventScroll: true });

  if (top < list.scrollTop) {
    list.scrollTop = top;
  } else if (bottom > list.scrollTop + list.clientHeight) {
    list.scrollTop = bottom - list.clientHeight;
  }
};

/** Puts the list back where it was once another example has opened. */
export const useSidebarScroll = (nav: RefObject<HTMLElement | null>) => {
  useLayoutEffect(() => {
    const list = nav.current;
    const link = list?.querySelector<HTMLElement>('a[aria-current="page"]');

    if (!list || !link) return;

    // The first time, the open example at the top with its controls below it
    list.scrollTop =
      sidebarMemory.scrollTop ?? link.offsetTop - list.offsetTop - GAP_PIXELS;

    if (sidebarMemory.refocus) focusInList(list, link);

    sidebarMemory.refocus = false;
  }, [nav]);
};
