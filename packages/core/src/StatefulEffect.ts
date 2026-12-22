/**
 * What the effects' classes share: a `state` to read, and a way to hear that
 * it changed. The React hooks select from it.
 * @example
 * ```tsx
 * import { StatefulEffect } from "@aeronautic/core";
 *
 * export class Beacon extends StatefulEffect<{ lit: boolean }> {
 *   protected _lit = false;
 *
 *   get state() {
 *     return { lit: this._lit };
 *   }
 *
 *   toggle() {
 *     this._lit = !this._lit;
 *     this._notify();
 *   }
 * }
 * ```
 */
export abstract class StatefulEffect<State extends object> {
  protected readonly _listeners = new Set<() => void>();

  /** What it comes to now. */
  abstract get state(): Readonly<State>;

  /**
   * Hear every change of `state`, in the frame it happens.
   * @param listener Called with nothing: read `state`
   * @returns How to stop
   */
  subscribe(listener: () => void): () => void {
    this._listeners.add(listener);

    return () => {
      this._listeners.delete(listener);
    };
  }

  /** @internal */
  _notify() {
    for (const listener of this._listeners) listener();
  }
}
