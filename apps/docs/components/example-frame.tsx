"use client";

import { Code2, ExternalLink, Play } from "lucide-react";
import { type FC, type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { repository } from "@/lib/shared";
import { type ExampleName, Live } from "./live";

/** A file of an example, highlighted. */
type ExampleSource = { file: string; block: ReactNode };

/** Whether an element has come within a screen of the window yet. */
const useSeen = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [isSeen, setSeen] = useState(false);

  useEffect(() => {
    const element = ref.current;

    if (!element || isSeen) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
      },
      { rootMargin: "100% 0px" },
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, [isSeen]);

  return [ref, isSeen] as const;
};

const Tab: FC<{
  isActive: boolean;
  onClick: () => void;
  children: ReactNode;
}> = ({ isActive, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    aria-pressed={isActive}
    className={cn(
      "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors [&_svg]:size-3.5",
      isActive
        ? "bg-fd-background text-fd-foreground shadow-sm"
        : "text-fd-muted-foreground hover:text-fd-foreground",
    )}
  >
    {children}
  </button>
);

/** The example's files, one shown, the others a tab away. */
const Sources: FC<{
  sources: ExampleSource[];
  shown: string;
  onShow: (file: string) => void;
}> = ({ sources, shown, onShow }) => (
  <>
    {sources.length > 1 && (
      <div className="flex gap-1 overflow-x-auto border-b px-3 py-1.5 font-mono">
        {sources.map(({ file }) => (
          <Tab
            key={file}
            isActive={file === shown}
            onClick={() => onShow(file)}
          >
            {file}
          </Tab>
        ))}
      </div>
    )}
    <div className="example-code max-h-[32rem] overflow-auto">
      {sources.find(({ file }) => file === shown)?.block}
    </div>
  </>
);

/**
 * A live example with its source a tab away. The canvas stays mounted while
 * the code shows, so switching back does not restart WebGPU.
 */
export const ExampleFrame: FC<{
  name: ExampleName;
  sources: ExampleSource[];
}> = ({ name, sources }) => {
  const [isCode, setCode] = useState(false);
  const [file, setFile] = useState(`${name}.tsx`);
  const [ref, isSeen] = useSeen();

  return (
    <figure className="not-prose my-6 overflow-hidden rounded-xl border bg-fd-card">
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
        <div className="flex gap-1 rounded-lg bg-fd-muted p-0.5">
          <Tab isActive={!isCode} onClick={() => setCode(false)}>
            <Play /> Preview
          </Tab>
          <Tab isActive={isCode} onClick={() => setCode(true)}>
            <Code2 /> Code
          </Tab>
        </div>
        <a
          href={`${repository}/blob/main/apps/docs/examples/${file}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-w-0 items-center gap-1 truncate font-mono text-xs text-fd-muted-foreground hover:text-fd-foreground"
        >
          {file}
          <ExternalLink className="size-3 shrink-0" />
        </a>
      </div>
      <div ref={ref} className={cn("example-slot", isCode && "hidden")}>
        {isSeen && <Live name={name} />}
      </div>
      {isCode && <Sources sources={sources} shown={file} onShow={setFile} />}
    </figure>
  );
};
