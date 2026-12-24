import {
  DocsBody,
  DocsDescription,
  DocsPage,
  DocsTitle,
  MarkdownCopyButton,
  ViewOptionsPopover,
} from "fumadocs-ui/layouts/docs/page";
import { createRelativeLink } from "fumadocs-ui/mdx";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getMDXComponents } from "@/components/mdx";
import { movedPaths, movedTo } from "@/lib/moved";
import { pageMarkdown, repository } from "@/lib/shared";
import { source } from "@/lib/source";

type Page = ReturnType<typeof source.getPages>[number];

const FIRST_LIBRARY = "afterburner";

/** Every library: the first slug of every page. */
const LIBRARIES = new Set(
  source.getPages().flatMap(({ slugs }) => slugs[0] ?? []),
);

/** Where a library's docs start. */
const startOf = (library: string) => `/docs/${library}/start/introduction/`;

/** What a page is written in: the reference is, by the packages themselves. */
const sourceUrl = ({ path, slugs: [library, section] }: Page) =>
  section === "reference"
    ? `${repository}/tree/main/packages/${library}/src`
    : `${repository}/blob/main/apps/docs/content/docs/${path}`;

/**
 * One docs page.
 * @param props Its slug
 * @returns The page
 */
const DocumentationPage = async (props: PageProps<"/docs/[[...slug]]">) => {
  const { slug } = await props.params;

  // /docs/ itself: start at the start
  if (slug === undefined) redirect(startOf(FIRST_LIBRARY));

  // A library's own root
  const [library = ""] = slug;

  if (slug.length === 1 && LIBRARIES.has(library)) redirect(startOf(library));

  const page = source.getPage(slug);

  if (!page) {
    const moved = movedTo(slug);
    const now = moved && source.getPage(moved);

    if (now) redirect(`${now.url}/`);

    notFound();
  }

  const { body: Body, toc } = await page.data.load();
  const markdown = pageMarkdown(page).url;

  return (
    <DocsPage toc={toc} full={page.data.full}>
      <DocsTitle>{page.data.title}</DocsTitle>
      <DocsDescription className="mb-0">
        {page.data.description}
      </DocsDescription>
      <div className="flex flex-row items-center gap-2 border-b pb-6">
        <MarkdownCopyButton markdownUrl={markdown} />
        <ViewOptionsPopover
          markdownUrl={markdown}
          githubUrl={sourceUrl(page)}
        />
      </div>
      <DocsBody>
        <Body
          // The element's own name, however short
          components={getMDXComponents({
            ["a"]: createRelativeLink(source, page),
          })}
        />
      </DocsBody>
    </DocsPage>
  );
};

export default DocumentationPage;

export const generateStaticParams = () => {
  const pages = source.getPages();

  // The old URLs, each a redirect to where its page is now
  const legacy = [
    ...pages
      .filter((page) => page.slugs[0] === FIRST_LIBRARY)
      .map((page) => page.slugs.slice(1)),
    ...movedPaths,
  ];

  return [
    { slug: [] },
    ...[...LIBRARIES].map((library) => ({ slug: [library] })),
    ...legacy.map((slug) => ({ slug })),
    ...source.generateParams(),
  ];
};

export const generateMetadata = async (
  props: PageProps<"/docs/[[...slug]]">,
): Promise<Metadata> => {
  const { slug } = await props.params;
  const page = slug ? source.getPage(slug) : undefined;

  if (!page) return {};

  return { title: page.data.title, description: page.data.description };
};
