import type { AudioListener } from "three";
import { Object3D } from "three";

/** An audio parameter that is at once whatever it was last told to be. */
class FakeParam {
  value = 0;

  setTargetAtTime(value: number, time: number) {
    // The fade that waits for a frame that never comes
    if (time === 0) this.value = value;
  }

  cancelScheduledValues() {}
}

class FakeNode {
  readonly gain = new FakeParam();
  // oxlint-disable-next-line id-length -- Web Audio's own name
  readonly Q = new FakeParam();
  readonly frequency = new FakeParam();
  readonly playbackRate = new FakeParam();
  readonly detune = new FakeParam();
  readonly offset = new FakeParam();
  readonly positionX = new FakeParam();
  readonly positionY = new FakeParam();
  readonly positionZ = new FakeParam();
  readonly inputs: FakeNode[] = [];
  buffer: unknown = null;
  isStopped = false;

  readonly context: object;

  constructor(context: object) {
    this.context = context;
  }

  connect(node: FakeNode | FakeParam) {
    if (node instanceof FakeNode) node.inputs.push(this);
  }

  addEventListener() {}
  disconnect() {}
  setPeriodicWave() {}
  start() {}

  stop() {
    this.isStopped = true;
  }
}

/** An audio context that plays nothing, and keeps what it is told. */
export class FakeContext extends EventTarget {
  sampleRate = 48_000;
  currentTime = 0;
  state = "suspended";
  readonly players: FakeNode[] = [];
  readonly panners: FakeNode[] = [];

  /** The gains after the first, which is all of it: round the head, then one a player */
  readonly outputs: FakeNode[] = [];
  protected _isFirstGain = true;

  createBiquadFilter = () => new FakeNode(this);
  createPeriodicWave = () => ({});

  createGain = () => {
    const gain = new FakeNode(this);

    if (!this._isFirstGain) this.outputs.push(gain);

    this._isFirstGain = false;

    return gain;
  };

  createPanner = () => {
    const panner = new FakeNode(this);

    this.panners.push(panner);

    return panner;
  };

  createBufferSource = () => {
    const source = new FakeNode(this);

    this.players.push(source);

    return source;
  };

  createOscillator = this.createBufferSource;
  createConstantSource = this.createBufferSource;

  createBuffer = () => ({ duration: 5, copyToChannel: () => {} });

  resume = () => {
    this.state = "running";
    this.dispatchEvent(new Event("statechange"));

    return Promise.resolve();
  };
}

/** Ears in a scene, whose audio context plays nothing. */
export const createFakeListener = () => {
  const context = new FakeContext();
  const input = new FakeNode(context);
  const listener = Object.assign(new Object3D(), {
    context,
    getInput: () => input,
  });

  return {
    context,
    input,
    listener: listener as unknown as AudioListener,

    /** Put the ears somewhere */
    place: (x: number, y: number, z: number) => {
      listener.position.set(x, y, z);
      listener.updateMatrixWorld();
    },
  };
};
