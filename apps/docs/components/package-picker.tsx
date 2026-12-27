"use client";

import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "fumadocs-ui/components/ui/popover";
import { Check, ChevronsUpDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type FC, type ReactNode, useState } from "react";
import { cn } from "@/lib/cn";

/** One package of the docs: a root folder of the page tree. */
export type PackageOption = {
  /** The folder's name in the URL: `lights` for `/docs/lights/…` */
  slug: string;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;

  /** Its first page */
  url: string;
};

type Group = { title: string; options: PackageOption[] };

/** The groups, in order. A package missing here goes under the last one. */
const GROUPS = [
  {
    title: "Effects",
    slugs: [
      "afterburner",
      "wing-vapor",
      "contrails",
      "lights",
      "countermeasures",
      "damage",
      "engine-sound",
      "rotor",
      "tires",
      "gunfire",
    ],
  },
  { title: "Flying", slugs: ["controls", "flight-model", "hud"] },
  { title: "Foundation", slugs: ["core"] },
];

const groupOptions = (options: PackageOption[]): Group[] => {
  const listed = new Set(GROUPS.flatMap(({ slugs }) => slugs));
  const others = options.filter(({ slug }) => !listed.has(slug));
  const last = GROUPS.length - 1;

  return GROUPS.map(({ title, slugs }, index) => ({
    title,
    options: [
      ...slugs.flatMap((slug) =>
        options.filter((option) => option.slug === slug),
      ),
      ...(index === last ? others : []),
    ],
  }));
};

const PackageLink: FC<{
  option: PackageOption;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ option, isSelected, onSelect }) => (
  <Link
    href={option.url}
    onClick={onSelect}
    aria-current={isSelected ? "true" : undefined}
    className="flex min-h-8 items-center gap-2 rounded-md px-2 py-1.5 hover:bg-fd-accent hover:text-fd-accent-foreground"
  >
    <span className="package-icon size-4 shrink-0 text-fd-muted-foreground empty:hidden">
      {option.icon}
    </span>
    <span className="shrink-0 text-sm font-medium">{option.title}</span>
    <span className="min-w-0 truncate text-[0.8125rem] text-fd-muted-foreground">
      {option.description}
    </span>
    <Check
      className={cn(
        "ms-auto size-3.5 shrink-0 text-fd-primary",
        !isSelected && "invisible",
      )}
    />
  </Link>
);

/**
 * The package switcher at the top of the sidebar: the packages in groups, one
 * line each, so the list fits a laptop's screen.
 */
export const PackagePicker: FC<{ options: PackageOption[] }> = ({
  options,
}) => {
  const [isOpen, setOpen] = useState(false);
  const pathname = usePathname();
  const selected = options.find(({ slug }) =>
    `${pathname}/`.startsWith(`/docs/${slug}/`),
  );

  if (!selected) return null;

  return (
    <Popover open={isOpen} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label="Switch package"
        className="flex items-center gap-2 rounded-lg border bg-fd-secondary/50 p-2 text-start text-fd-secondary-foreground transition-colors hover:bg-fd-accent data-[popup-open]:bg-fd-accent"
      >
        <span className="package-icon size-5 shrink-0 empty:hidden">
          {selected.icon}
        </span>
        <span className="text-sm font-medium">{selected.title}</span>
        <ChevronsUpDown className="ms-auto size-4 shrink-0 text-fd-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="flex w-80 max-w-[calc(100vw-2rem)] flex-col p-1 fd-scroll-container"
      >
        {groupOptions(options).map((group) => (
          <section
            key={group.title}
            aria-label={group.title}
            className="flex flex-col not-first:mt-1 not-first:border-t not-first:pt-1"
          >
            <p className="px-2 pt-1.5 pb-1 text-xs font-medium text-fd-muted-foreground">
              {group.title}
            </p>
            {group.options.map((option) => (
              <PackageLink
                key={option.slug}
                option={option}
                isSelected={option === selected}
                onSelect={() => setOpen(false)}
              />
            ))}
          </section>
        ))}
      </PopoverContent>
    </Popover>
  );
};
