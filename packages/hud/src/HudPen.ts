import { createQuadGeometry, devWarn } from "@aeronautic/core";
import type { InstancedBufferGeometry } from "three";
import { GLYPH_ADVANCE, GLYPH_WIDTH, GLYPHS } from "./glyphs";
import type { HudStyle } from "./symbols/symbolTypes";

// What a symbol is written with
// See docs/design/hud.md

/** Which side of its position a text is on. */
export type HudTextAlign = "left" | "center" | "right";

/** How a number is written. */
export type HudNumberFormat = {
  /** Digits after the point. None by default */
  decimals?: number;

  /** Digits before it at least, zeros filling: 3 writes a heading's 005 */
  digits?: number;

  /** `center` by default */
  align?: HudTextAlign;
};

const PLAIN: HudNumberFormat = {};
const CIRCLE_SIDES = 24;
const ZERO = 48;
const MINUS = 45;
const POINT = 46;
const LONGEST = 24;

const POWERS = [1, 10, 100, 1000, 10_000];

/**
 * The strokes the pen holds: the default symbols take under a third.
 * @internal
 */
export const MAX_STROKES = 3072;

/** @internal */
export const STROKE_ATTRIBUTES = ["stroke", "ink"] as const;

const warnFull = () =>
  devWarn(
    "hud:strokes",
    `The HUD's symbols take more than ${MAX_STROKES} strokes: draw fewer, or simpler ones.`,
  );

/**
 * Writes the HUD's strokes, as its tube's beam does.
 *
 * Everything is in radians from the boresight, x to the right and y up, on the
 * plane a unit ahead of the eye: a point there is a direction, and a straight
 * line stays one.
 * @example
 * ```tsx
 * import { type HudPen, Hud } from "@aeronautic/hud";
 *
 * const hud = new Hud();
 *
 * hud.addSymbol({
 *   draw: (pen: HudPen) => {
 *     pen.circle(0, 0, 0.025);
 *     pen.text("GUN", 0, -0.04, "center");
 *   },
 * });
 * ```
 */
export class HudPen {
  /** A quad a stroke, written in place. @internal */
  readonly _geometry: InstancedBufferGeometry = createQuadGeometry(
    "line",
    MAX_STROKES,
    STROKE_ATTRIBUTES,
  );

  /** x, y, x, y a stroke. @internal */
  readonly _strokes = this._geometry.getAttribute("stroke")
    .array as Float32Array;

  /** Its red, green and blue, and its width over the HUD's. @internal */
  readonly _inks = this._geometry.getAttribute("ink").array as Float32Array;

  /** How many are written. @internal */
  _count = 0;

  /** How high its characters are, radians */
  characterHeight = 0.01;

  /** The strokes' luminance from here on, over the HUD's */
  brightness = 1;

  /** Their width from here on, over the HUD's */
  lineWidthScale = 1;

  protected _scale = 1;
  protected _red = 1;
  protected _green = 1;
  protected _blue = 1;
  protected _x = 0;
  protected _y = 0;
  protected _cosine = 1;
  protected _sine = 0;
  protected readonly _codes = new Uint8Array(LONGEST);

  /** How many strokes this frame has so far */
  get count(): number {
    return this._count;
  }

  /**
   * How much larger than written everything comes out: the symbol's `scale`.
   * Divide by it what must keep its place on the world
   */
  get scale(): number {
    return this._scale;
  }

  /**
   * Start a symbol, as its style has it.
   * @param rgb Its colour
   * @param characterHeight When it does not say
   * @hot
   * @internal
   */
  _begin(
    style: HudStyle,
    rgb: readonly [number, number, number],
    characterHeight: number,
  ) {
    this.characterHeight = style.characterHeightRadians ?? characterHeight;
    this.brightness = style.brightness ?? 1;
    this.lineWidthScale = style.lineWidthScale ?? 1;
    this._scale = style.scale ?? 1;
    this._red = rgb[0];
    this._green = rgb[1];
    this._blue = rgb[2];
    this.reset();
  }

  /**
   * Draw from here on about a point, turned: for a symbol that rolls. Each
   * call replaces the last, and every symbol starts unturned. A symbol's
   * `scale` is about this point.
   * @param x To the right of the boresight
   * @param y Above it
   * @param angleRadians Anticlockwise
   * @hot
   */
  place(x: number, y: number, angleRadians = 0) {
    this._x = x;
    this._y = y;
    this._cosine = Math.cos(angleRadians);
    this._sine = Math.sin(angleRadians);
  }

  /**
   * Back to the boresight, upright.
   * @hot
   */
  reset() {
    this.place(0, 0);
  }

  /**
   * One straight stroke.
   * @hot
   */
  line(fromX: number, fromY: number, toX: number, toY: number) {
    if (this._count === MAX_STROKES) {
      warnFull();

      return;
    }

    const at = this._count++ * 4;
    const { _strokes: strokes, _inks: inks, brightness } = this;
    const cosine = this._cosine * this._scale;
    const sine = this._sine * this._scale;

    strokes[at] = this._x + fromX * cosine - fromY * sine;
    strokes[at + 1] = this._y + fromX * sine + fromY * cosine;
    strokes[at + 2] = this._x + toX * cosine - toY * sine;
    strokes[at + 3] = this._y + toX * sine + toY * cosine;
    inks[at] = this._red * brightness;
    inks[at + 1] = this._green * brightness;
    inks[at + 2] = this._blue * brightness;
    inks[at + 3] = this.lineWidthScale;
  }

  /**
   * A box.
   * @hot
   */
  box(left: number, bottom: number, right: number, top: number) {
    this.line(left, bottom, right, bottom);
    this.line(right, bottom, right, top);
    this.line(right, top, left, top);
    this.line(left, top, left, bottom);
  }

  /**
   * A circle.
   * @hot
   */
  circle(x: number, y: number, radius: number) {
    let lastX = x + radius;
    let lastY = y;

    for (let side = 1; side <= CIRCLE_SIDES; side++) {
      const angle = (side / CIRCLE_SIDES) * Math.PI * 2;
      const nextX = x + Math.cos(angle) * radius;
      const nextY = y + Math.sin(angle) * radius;

      this.line(lastX, lastY, nextX, nextY);
      lastX = nextX;
      lastY = nextY;
    }
  }

  /**
   * How wide so many characters are, radians.
   * @hot
   */
  widthOf(characters: number): number {
    return (
      Math.max(characters * GLYPH_ADVANCE - (GLYPH_ADVANCE - GLYPH_WIDTH), 0) *
      this.characterHeight
    );
  }

  /**
   * Write a text: capitals, digits and `- + . : /`. Anything else is a space.
   * @param text At most 24 characters
   * @param x Its left, middle or right, as `align` says
   * @param y Its middle
   * @param align `center` by default
   * @hot
   */
  text(text: string, x: number, y: number, align: HudTextAlign = "center") {
    const length = Math.min(text.length, LONGEST);

    for (let index = 0; index < length; index++) {
      this._codes[index] = text.charCodeAt(index);
    }

    this.write(length, x, y, align);
  }

  /**
   * Write a number, rounded, with no string made of it.
   * @param value The number. One that is not finite writes nothing
   * @param x Its left, middle or right, as the format says
   * @param y Its middle
   * @param format Its digits, and which side it is on
   * @hot
   */
  number(value: number, x: number, y: number, format: HudNumberFormat = PLAIN) {
    if (!Number.isFinite(value)) return;

    const decimals = Math.min(format.decimals ?? 0, POWERS.length - 1);
    const rounded = Math.round(Math.abs(value) * POWERS[decimals]);
    const digits = Math.max((format.digits ?? 1) + decimals, decimals + 1);
    const length = this.spell(rounded, decimals, digits);

    // Rounded to nothing is not a negative nothing
    const from = value < 0 && rounded > 0 ? length + 1 : length;

    if (from > length) this._codes[LONGEST - from] = MINUS;

    this._codes.copyWithin(0, LONGEST - from, LONGEST);
    this.write(from, x, y, format.align ?? "center");
  }

  /**
   * Spell a whole number at the end of the codes, the point put in.
   * @returns How many characters
   * @hot
   */
  protected spell(whole: number, decimals: number, digits: number): number {
    let left = whole;
    let length = 0;

    for (
      let digit = 0;
      (digit < digits || left > 0) && length < LONGEST - 2;
      digit++
    ) {
      if (digit === decimals && decimals > 0) {
        this._codes[LONGEST - ++length] = POINT;
      }

      this._codes[LONGEST - ++length] = ZERO + (left % 10);
      left = Math.floor(left / 10);
    }

    return length;
  }

  /** @hot */
  protected write(length: number, x: number, y: number, align: HudTextAlign) {
    const height = this.characterHeight;
    const width = this.widthOf(length);
    const start =
      align === "left" ? x : align === "right" ? x - width : x - width / 2;

    for (let index = 0; index < length; index++) {
      const glyph = GLYPHS[this._codes[index]] ?? null;
      const left = start + index * GLYPH_ADVANCE * height;

      if (glyph === null) continue;

      for (let at = 0; at < glyph.length; at += 4) {
        this.line(
          left + glyph[at] * height,
          y + glyph[at + 1] * height,
          left + glyph[at + 2] * height,
          y + glyph[at + 3] * height,
        );
      }
    }
  }
}
