import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { getLayoutTabs } from "fumadocs-ui/layouts/shared";
import type { ReactNode } from "react";
import { type PackageOption, PackagePicker } from "@/components/package-picker";
import { baseOptions } from "@/lib/layout.shared";
import { source } from "@/lib/source";

/** The packages for the picker: each root folder, by its first page. */
const packageOptions = (
  tree: ReturnType<typeof source.getPageTree>,
): PackageOption[] =>
  getLayoutTabs(tree).map(({ title, description, icon, url }) => ({
    slug: url.split("/")[2] ?? "",
    title,
    description,
    icon,
    url,
  }));

/** The docs: the sidebar, with the package picker on it, and the search. */
const Layout = ({ children }: { children: ReactNode }) => {
  const tree = source.getPageTree();

  return (
    <DocsLayout
      tree={tree}
      {...baseOptions()}
      tabs={false}
      sidebar={{
        banner: <PackagePicker key="packages" options={packageOptions(tree)} />,
      }}
    >
      {children}
    </DocsLayout>
  );
};

export default Layout;
