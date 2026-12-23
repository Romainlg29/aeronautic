import { BookOpen } from "lucide-react";
import { type FC, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { ExampleFilter } from "./ExampleFilter";
import { ExampleList } from "./ExampleList";
import { useNavigation } from "./navigation";
import { sidebarMemory, useSidebarScroll } from "./sidebarMemory";
import { useSheet } from "./useSheet";

const REPOSITORY_URL = "https://github.com/Romainlg29/aeronautic";

/** The docs, which the playground is published beside. */
const DOCS_URL = `${import.meta.env.BASE_URL}../`;

const BUTTON =
  "inline-flex shrink-0 items-center justify-center rounded-md font-medium outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** GitHub's mark: lucide ships no brand icons. */
const GitHubMark: FC = () => (
  <svg
    viewBox="0 0 16 16"
    fill="currentColor"
    aria-hidden="true"
    className="size-4"
  >
    <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.92-.89-1.17-.89-1.17-.73-.5.06-.49.06-.49.8.06 1.23.83 1.23.83.72 1.22 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 8 0" />
  </svg>
);

const SidebarHeader: FC = () => (
  <header className="flex items-center gap-2.5 px-4 pt-3.5 pb-2">
    <img
      src={`${import.meta.env.BASE_URL}favicon.svg`}
      alt=""
      className="size-4"
    />
    <span className="truncate text-sm font-semibold tracking-tight whitespace-nowrap">
      aeronautic{" "}
      <span className="font-medium text-muted-foreground">Playground</span>
    </span>
    <a
      href={REPOSITORY_URL}
      aria-label="Source on GitHub"
      className={cn(BUTTON, "ml-auto size-8 text-muted-foreground")}
    >
      <GitHubMark />
    </a>
    <a
      href={DOCS_URL}
      className={cn(BUTTON, "h-7 gap-1.5 border px-2.5 text-[12.5px]")}
    >
      <BookOpen aria-hidden="true" className="size-4" />
      Docs
    </a>
  </header>
);

/**
 * The gallery's one panel over the scene, the height of the window: every
 * example in groups, the open one's controls in place under its name. On a
 * phone it is a sheet at the bottom: `useSheet`, and gallery.css.
 */
export const Sidebar: FC<{ controls: HTMLElement }> = ({ controls }) => {
  const { current } = useNavigation();
  const [filter, setFilter] = useState(sidebarMemory.filter);
  const nav = useRef<HTMLElement>(null);
  const card = useRef<HTMLElement>(null);
  const { stop, raise, step, handle } = useSheet(card);

  useSidebarScroll(nav);

  return (
    <section
      ref={card}
      aria-label={current.title}
      data-stop={stop}
      className={cn(
        "example-card absolute z-10 flex w-[min(340px,calc(100vw-84px))] flex-col overflow-hidden rounded-xl border bg-[oklch(0.17_0_0)] text-[13px] leading-normal text-foreground shadow-2xl shadow-black/50 [contain:layout_paint]",
        "top-[max(12px,env(safe-area-inset-top))] bottom-[max(12px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))]",
      )}
    >
      <h1 className="sr-only">{current.title}</h1>
      <div className="example-handle" {...handle}>
        <button
          type="button"
          className="example-grabber"
          aria-label={stop === "full" ? "Lower the panel" : "Raise the panel"}
          onClick={step}
        />
        <SidebarHeader />
      </div>
      <ExampleFilter
        value={filter}
        onFocus={raise}
        onChange={(value) => {
          sidebarMemory.filter = value;
          setFilter(value);
        }}
      />
      <nav
        ref={nav}
        aria-label="Examples"
        onScroll={(event) => {
          sidebarMemory.scrollTop = event.currentTarget.scrollTop;
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-3 [scrollbar-color:var(--color-muted)_transparent] [scrollbar-width:thin]"
      >
        <ExampleList filter={filter} controls={controls} />
      </nav>
    </section>
  );
};
