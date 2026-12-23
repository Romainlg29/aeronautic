import { Search } from "lucide-react";
import { type FC, useEffect, useRef } from "react";

const isTyping = ({ target }: KeyboardEvent) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;

/** Narrows the list by title. `/` jumps to it, as on most docs. */
export const ExampleFilter: FC<{
  value: string;
  onChange: (value: string) => void;

  /** Makes room for the list over a phone's keyboard */
  onFocus: () => void;
}> = ({ value, onChange, onFocus }) => {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const focus = (event: KeyboardEvent) => {
      if (event.key !== "/" || isTyping(event)) return;

      event.preventDefault();
      input.current?.focus();
    };

    addEventListener("keydown", focus);

    return () => removeEventListener("keydown", focus);
  }, []);

  return (
    <label className="mx-3 mb-1 flex h-8 items-center gap-2 rounded-md border bg-background/40 px-2.5 text-muted-foreground focus-within:ring-[3px] focus-within:ring-ring/50">
      <Search className="size-3.5" aria-hidden="true" />
      <input
        ref={input}
        type="search"
        onFocus={onFocus}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Filter examples"
        aria-label="Filter examples"
        className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
      />
      <kbd className="rounded border px-1.5 font-mono text-[10.5px] leading-4">
        /
      </kbd>
    </label>
  );
};
