// The stroke characters, each a pen's path on a grid 4 wide and 6 high
// See docs/design/hud.md

/** A character's strokes, by its code: x, y, x, y a stroke, one unit high. */
export type Glyph = Float32Array;

const GRID_WIDTH = 4;
const GRID_HEIGHT = 6;

/**
 * How wide a character is for its height, and how far apart two are: 14 by 24
 * minutes of arc (MIL-HDBK-87213), a third of the height between them
 * @internal
 */
export const GLYPH_WIDTH = 14 / 24;
/** @internal */
export const GLYPH_ADVANCE = GLYPH_WIDTH + 1 / 3;

/** Points as pairs of digits; a bar lifts the pen. */
const PATHS: readonly (readonly [string, string])[] = [
  ["0", "10 30 41 45 36 16 05 01 10"],
  ["1", "14 26 20|10 30"],
  ["2", "05 16 36 45 44 00 40"],
  ["3", "05 16 36 45 44 33 42 41 30 10 01|13 33"],
  ["4", "30 36 02 42"],
  ["5", "46 06 03 33 42 41 30 10 01"],
  ["6", "45 36 16 05 01 10 30 41 42 33 03"],
  ["7", "06 46 20"],
  ["8", "13 04 05 16 36 45 44 33 13 02 01 10 30 41 42 33"],
  ["9", "01 10 30 41 45 36 16 05 04 13 43"],
  ["A", "00 04 26 44 40|02 42"],
  ["B", "00 06 36 45 44 33 42 41 30 00|03 33"],
  ["C", "45 36 16 05 01 10 30 41"],
  ["D", "00 06 26 44 42 20 00"],
  ["E", "46 06 00 40|03 33"],
  ["F", "46 06 00|03 33"],
  ["G", "45 36 16 05 01 10 30 41 43 23"],
  ["H", "00 06|40 46|03 43"],
  ["I", "10 30|16 36|20 26"],
  ["J", "46 41 30 10 01"],
  ["K", "00 06|46 02|13 40"],
  ["L", "06 00 40"],
  ["M", "00 06 23 46 40"],
  ["N", "00 06 40 46"],
  ["O", "10 30 41 45 36 16 05 01 10"],
  ["P", "00 06 36 45 44 33 03"],
  ["Q", "10 30 41 45 36 16 05 01 10|22 40"],
  ["R", "00 06 36 45 44 33 03|23 40"],
  ["S", "45 36 16 05 04 13 33 42 41 30 10 01"],
  ["T", "06 46|26 20"],
  ["U", "06 01 10 30 41 46"],
  ["V", "06 20 46"],
  ["W", "06 10 23 30 46"],
  ["X", "00 46|06 40"],
  ["Y", "06 23 46|23 20"],
  ["Z", "06 46 00 40"],
  ["-", "03 43"],
  ["+", "03 43|21 25"],
  [".", "20 21"],
  [":", "21 22|24 25"],
  ["/", "00 46"],
];

const readPath = (path: string): Glyph => {
  const strokes: number[] = [];

  for (const drawn of path.split("|")) {
    const points = drawn
      .split(" ")
      .map((point) => [
        (Number(point[0]) / GRID_WIDTH) * GLYPH_WIDTH,
        Number(point[1]) / GRID_HEIGHT - 0.5,
      ]);

    for (let index = 1; index < points.length; index++) {
      strokes.push(...points[index - 1], ...points[index]);
    }
  }

  return Float32Array.from(strokes);
};

const readGlyphs = () => {
  const glyphs = Array.from<Glyph | null>({ length: 128 }).fill(null);

  for (const [character, path] of PATHS) {
    glyphs[character.charCodeAt(0)] = readPath(path);
  }

  return glyphs;
};

/**
 * Every character there is, by its code: from its left edge, about its middle.
 * One with no strokes is null, and leaves a space
 * @internal
 */
export const GLYPHS: readonly (Glyph | null)[] = readGlyphs();
