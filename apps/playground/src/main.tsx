import { createRoot } from "react-dom/client";
import { Gallery } from "./Gallery";
import "./styles.css";

const query = new URLSearchParams(location.search);
const scene = query.get("scene");
const root = document.querySelector<HTMLElement>("#root");

if (!root) throw new Error('Put <div id="root"> in index.html');

if (scene === null) {
  createRoot(root).render(<Gallery name={query.get("example") ?? undefined} />);
} else {
  const { drawScene } = await import("./scenes/draw");

  await drawScene(scene, root);
}
