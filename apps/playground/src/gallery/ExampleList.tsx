import { type FC, memo, type MouseEvent, useCallback } from "react";
import { cn } from "@/lib/cn";
import { CATALOG, type CatalogEntry, entryHref } from "./catalog";
import { useNavigation } from "./navigation";
import { sidebarMemory } from "./sidebarMemory";

/** A click the browser should keep: a new tab, a new window, a download. */
const isBrowsers = (event: MouseEvent) =>
  event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0;

/** Kept from rendering with an open example's sliders. */
const ExampleLink = memo<{ entry: CatalogEntry; active: boolean }>(
  ({ entry, active }) => {
    const { open } = useNavigation();

    return (
      <a
        href={entryHref(entry)}
        aria-current={active ? "page" : undefined}
        onClick={(event) => {
          if (isBrowsers(event)) return;

          event.preventDefault();
          sidebarMemory.refocus = !active;
          open(entry);
        }}
        className={cn(
          "flex items-center gap-2.5 rounded-md px-2 no-underline outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          active
            ? "h-9 text-[14px] font-semibold tracking-tight text-foreground"
            : "h-8 text-muted-foreground hover:bg-accent/60 hover:text-foreground",
        )}
      >
        <span className="truncate">{entry.title}</span>
        {entry.hint !== undefined && (
          <span className="ml-auto font-mono text-[10.5px] font-normal text-muted-foreground/70">
            {entry.hint}
          </span>
        )}
      </a>
    );
  },
);

ExampleLink.displayName = "ExampleLink";

/** What the open example shows, and its controls, which it draws itself. */
const ExampleDetail: FC<{ description: string; controls: HTMLElement }> = ({
  description,
  controls,
}) => {
  const place = useCallback(
    (element: HTMLDivElement | null) => void element?.append(controls),
    [controls],
  );

  return (
    <div className="px-3 pb-3">
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        {description}
      </p>
      <div ref={place} className="example-panel" />
    </div>
  );
};

/** Every example whose title has the filter's words in it, in groups. */
export const ExampleList: FC<{ filter: string; controls: HTMLElement }> = ({
  filter,
  controls,
}) => {
  const { current } = useNavigation();
  const words = filter.trim().toLowerCase();
  const groups = CATALOG.map(({ title, entries }) => ({
    title,
    entries: entries.filter((entry) =>
      entry.title.toLowerCase().includes(words),
    ),
  })).filter(({ entries }) => entries.length > 0);

  if (groups.length === 0) {
    return (
      <p className="px-2 pt-4 text-muted-foreground">
        No example matches “{filter}”.
      </p>
    );
  }

  return groups.map(({ title, entries }) => (
    <div key={title} className="mt-3.5">
      <h2 className="mb-1 px-2 text-[11.5px] font-medium text-muted-foreground">
        {title}
      </h2>
      <ul>
        {entries.map((entry) => {
          const active = entry === current;

          return (
            <li
              key={entry.name}
              className={cn(
                active && "my-1 rounded-lg bg-white/[0.05] ring-1 ring-border",
              )}
            >
              <ExampleLink entry={entry} active={active} />
              {active && (
                <ExampleDetail
                  description={entry.description}
                  controls={controls}
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  ));
};
