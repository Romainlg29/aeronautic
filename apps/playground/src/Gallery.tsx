import { createElement, type FC, Suspense } from "react";
import { FIRST_EXAMPLE, GROUPS, exampleNamed, titleOf } from "./examples";

const Sidebar: FC<{ current: string }> = ({ current }) => (
  <nav className="sidebar" aria-label="Examples">
    <a className="sidebar-title" href="../">
      aeronautic
    </a>
    {GROUPS.map(({ title, names }) => (
      <section key={title}>
        <h2>{title}</h2>
        {names.map((name) => (
          <a
            key={name}
            href={`?example=${name}`}
            aria-current={name === current ? "page" : undefined}
          >
            {titleOf(name)}
          </a>
        ))}
      </section>
    ))}
  </nav>
);

/**
 * The docs' examples, one at a time, full window. A link is a page load: each
 * example has its own WebGPU device, and leaves nothing behind.
 */
export const Gallery: FC<{ name?: string }> = ({ name = FIRST_EXAMPLE }) => (
  <div className="gallery">
    <Sidebar current={name} />
    <main>
      <Suspense
        fallback={<div className="example example-fallback">Starting…</div>}
      >
        {createElement(exampleNamed(name))}
      </Suspense>
    </main>
  </div>
);
