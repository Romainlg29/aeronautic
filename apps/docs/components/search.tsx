"use client";

import { useStaticSearch } from "fumadocs-core/search/client/orama-static";
import {
  SearchDialogClose,
  SearchDialogContent,
  SearchDialogHeader,
  SearchDialogIcon,
  SearchDialogInput,
  SearchDialogList,
  SearchDialogOverlay,
  SearchDialog as Dialog,
  type SharedProps,
} from "fumadocs-ui/components/dialog/search";
import { basePath } from "@/lib/shared";

/** The index, built once, at export, and searched in the browser. */
const INDEX = { from: `${basePath}/search.json` };

/**
 * The search dialog, over the static index.
 * @param props Open state, from the provider
 * @returns The dialog
 */
export const SearchDialog = (props: SharedProps) => {
  const { search, onSearchChange, isLoading, data } = useStaticSearch(INDEX);

  return (
    <Dialog
      search={search}
      onSearchChange={onSearchChange}
      isLoading={isLoading}
      {...props}
    >
      <SearchDialogOverlay />
      <SearchDialogContent>
        <SearchDialogHeader>
          <SearchDialogIcon />
          <SearchDialogInput />
          <SearchDialogClose />
        </SearchDialogHeader>
        <SearchDialogList items={data?.items ?? null} />
      </SearchDialogContent>
    </Dialog>
  );
};
