import { createRoot } from "react-dom/client";
import { Gallery } from "./gallery/Gallery";
import "./styles.css";

const scene = new URLSearchParams(location.search).get("scene");
const root = document.querySelector<HTMLElement>("#root");

if (!root) throw new Error('Put <div id="root"> in index.html');

if (scene === null) {
  createRoot(root).render(<Gallery />);
} else {
  const { drawScene } = await import("./scenes/draw");

  await drawScene(scene, root);
}
