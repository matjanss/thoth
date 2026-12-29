// How both workers run models: the runtime that this site serves itself, and the models stored in this browser.
import './net.js'; // First, so that nothing below can use the network without permission.
import { env } from './lib/transformers-4.4.0/transformers.min.js';
import { MODEL_CACHE } from './edition.js';

// Without these paths Transformers.js gets the runtime from jsDelivr. The service worker stores it, so no second copy.
// Safari, and every browser on an iPhone, needs hundreds of MB more for the usual build, which can be too much for a
// phone: https://github.com/huggingface/transformers.js/issues/1835. Older versions of Safari can't run the other one.
const isWebKit = /AppleWebKit/.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent);
const BUILD = isWebKit && 'Suspending' in WebAssembly && 'promising' in WebAssembly ? 'jspi' : 'asyncify';
const RUNTIME = new URL(`./lib/onnxruntime-web-1.31.1/ort-wasm-simd-threaded.${BUILD}`, import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = { mjs: `${RUNTIME}.mjs`, wasm: `${RUNTIME}.wasm` };
env.useWasmCache = false;

export const openModels = () => caches.open(MODEL_CACHE);

// Remembers the weights that are read from storage, because the graphics chip gets a copy, and browsers can be slow to
// clean up the original.
let weights = [];
export function keepTrack(buffer) {
  weights.push(buffer);
  return buffer;
}

// Only for models that have finished loading. Detaching a buffer frees its memory at once.
export function freeWeights() {
  for (const buffer of weights) buffer.transfer?.(0);
  weights = [];
}

// `match` finds a stored file by its address, and `put` stores one.
export function useStorage(match, put) {
  env.useCustomCache = true;
  env.customCache = { match, put };
}
