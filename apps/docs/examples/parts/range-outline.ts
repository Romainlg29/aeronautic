import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  DoubleSide,
} from "three/webgpu";

const FILL_OPACITY = 0.12;

/**
 * A range all round, level about the origin: an outline and what it encloses.
 * Its points go from the nose, at -Z, by the right wing.
 */
export class RangeOutline {
  readonly line: Line<BufferGeometry, LineBasicMaterial>;
  readonly fill: Mesh<BufferGeometry, MeshBasicMaterial>;

  protected readonly places: BufferAttribute;

  /**
   * @param points How many, the last over the first
   * @param color Its colour
   */
  constructor(points: number, color: string) {
    // The middle comes last, for the line to leave it out
    this.places = new BufferAttribute(new Float32Array((points + 1) * 3), 3);
    this.places.setUsage(DynamicDrawUsage);

    const outline = new BufferGeometry();
    const surface = new BufferGeometry();
    const corners: number[] = [];

    for (let point = 1; point < points; point++) {
      corners.push(points, point - 1, point);
    }

    outline.setAttribute("position", this.places);
    outline.setDrawRange(0, points);
    surface.setAttribute("position", this.places);
    surface.setIndex(corners);

    this.line = new Line(outline, new LineBasicMaterial({ color }));
    this.fill = new Mesh(
      surface,
      new MeshBasicMaterial({
        color,
        side: DoubleSide,
        transparent: true,
        opacity: FILL_OPACITY,
        depthWrite: false,
      }),
    );

    // Its places change every frame, and its bounds would not follow
    this.line.frustumCulled = false;
    this.fill.frustumCulled = false;
  }

  /** @hot */
  setPoint(point: number, right: number, aft: number) {
    this.places.setXYZ(point, right, 0, aft);
  }

  /** @hot */
  update() {
    this.places.needsUpdate = true;
  }

  dispose() {
    this.line.geometry.dispose();
    this.line.material.dispose();
    this.fill.geometry.dispose();
    this.fill.material.dispose();
  }
}
