#!/bin/sh
# Puts the libraries in site/lib, so that the page serves them itself instead of loading them from another site.
# When a version changes, also change it in site/worker.js, or in site/mp3-worker.js and site/sw.js. The folder names keep stored copies from going stale.
set -eu
lib="$(cd "$(dirname "$0")/.." && pwd)/site/lib"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT

get() { # address, SHA-256, target folder, files
  curl -fsSL "$1" -o "$temp/package.tgz"
  echo "$2  $temp/package.tgz" | shasum -a 256 -c -
  mkdir -p "$temp/files" "$lib/$3"
  tar xzf "$temp/package.tgz" -C "$temp/files"
  for file in $4; do cp "$temp/files/package/$file" "$lib/$3/"; done
  rm -rf "$temp/files"
}

get https://registry.npmjs.org/@huggingface/transformers/-/transformers-4.4.0.tgz \
  e5c55d4f27080811827a54b159fbd3b31666c4fc67cd008ea7d3bf446e6cca45 \
  transformers-4.4.0 'LICENSE dist/transformers.min.js'
get https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz \
  bdccdb9fbb9ab537247c0c734e9b1d2b1b338b4f2a09faa58f0dc1cfa27c312c \
  onnxruntime-web-1.31.1 'dist/ort-wasm-simd-threaded.asyncify.mjs dist/ort-wasm-simd-threaded.asyncify.wasm dist/ort-wasm-simd-threaded.jspi.mjs dist/ort-wasm-simd-threaded.jspi.wasm'
get https://registry.npmjs.org/wasm-media-encoders/-/wasm-media-encoders-0.7.0.tgz \
  1ffcadae8dd439253148dfc5e73dd1a0be89b61ba342886707d8b39123f26adc \
  wasm-media-encoders-0.7.0 'LICENSE dist/umd/WasmMediaEncoder.min.js wasm/mp3.wasm'
