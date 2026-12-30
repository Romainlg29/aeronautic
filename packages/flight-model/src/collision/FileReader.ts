import type { Vec3 } from "../types";

const decoder = new TextDecoder();

/**
 * Takes a little-endian file apart from its start, and refuses one that ends too
 * early.
 * @internal
 */
export class FileReader {
  readonly size: number;

  protected readonly _view: DataView;
  protected _at = 0;

  constructor(file: ArrayBuffer | ArrayBufferView) {
    this._view =
      file instanceof ArrayBuffer
        ? new DataView(file)
        : new DataView(file.buffer, file.byteOffset, file.byteLength);
    this.size = this._view.byteLength;
  }

  get isAtEnd(): boolean {
    return this._at === this.size;
  }

  refuse(what: string): never {
    throw new Error(
      `@aeronautic/flight-model: ${what}. Capture the model again with \`collision-capture\`.`,
    );
  }

  refuseDamaged(): never {
    return this.refuse("this collision shape is damaged");
  }

  byte(): number {
    return this._view.getUint8(this.take(1));
  }

  count(): number {
    return this._view.getUint16(this.take(2), true);
  }

  word(): number {
    return this._view.getUint32(this.take(4), true);
  }

  number(): number {
    const value = this._view.getFloat32(this.take(4), true);

    return Number.isFinite(value) ? value : this.refuseDamaged();
  }

  place(): Vec3 {
    return [this.number(), this.number(), this.number()];
  }

  name(): string {
    const length = this.count();
    const { buffer, byteOffset } = this._view;

    return decoder.decode(
      new Uint8Array(buffer, byteOffset + this.take(length), length),
    );
  }

  /** Something that comes several times, after how many times it does */
  list<Item>(read: (file: FileReader) => Item): Item[] {
    return Array.from({ length: this.count() }, () => read(this));
  }

  /** Where the next bytes are, passed */
  protected take(bytes: number): number {
    const at = this._at;

    this._at += bytes;
    if (this._at > this.size) this.refuseDamaged();

    return at;
  }
}
