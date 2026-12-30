import {
  DirectionSquare,
  type DirectionSquareContents,
} from "./DirectionSquare";

/** What the files of `radar-capture` and `infrared-capture` have in common. */
export type SignatureContents<Band> = DirectionSquareContents & {
  bands: readonly Band[];
};

/**
 * How an aircraft is seen from any side, in each of its states and bands.
 * @internal
 */
export class SignatureSquare<
  Band extends { name: string },
> extends DirectionSquare {
  /** The bands it was captured in */
  readonly bands: readonly Band[];

  constructor(contents: SignatureContents<Band>) {
    super(
      contents,
      contents.bands.map((band) => band.name),
    );
    this.bands = contents.bands;
  }

  /**
   * The number of a band, for `look`. Ask once and keep it.
   * @param name The band's name
   * @returns Its number. A band that the file does not have throws
   */
  band(name: string): number {
    return this.numberOf(this.layerNames, name, "band");
  }
}
