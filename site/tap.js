// Runs on the browser's audio thread and passes the sound on to the page while it is recorded, one list per input.
const BLOCK = 4096; // About 0.1 seconds

class Tap extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.count = options.numberOfInputs;
    this.start();
  }

  start() {
    this.blocks = Array.from({ length: this.count }, () => new Float32Array(BLOCK));
    this.filled = 0;
  }

  process(inputs, [[output]]) {
    // An input that sends nothing counts as silence, so that all inputs stay equally long.
    this.blocks.forEach((block, i) => inputs[i][0] && block.set(inputs[i][0], this.filled));
    this.filled += output.length;
    if (this.filled >= BLOCK) {
      this.port.postMessage(this.blocks, this.blocks.map((block) => block.buffer));
      this.start();
    }
    return true;
  }
}

registerProcessor('tap', Tap);
