#!/bin/sh
# Puts the libraries in site/lib, so that the page serves them itself instead of loading them from another site.
# When a version changes, also change it in site/worker.js, in site/mp3-worker.js and site/sw.js, or in site/age.js and site/sw.js. The folder names keep stored copies from going stale.
set -eu
lib="$(cd "$(dirname "$0")/.." && pwd)/site/lib"
temp="$(mktemp -d)"
trap 'rm -rf "$temp"' EXIT

unpack() { # address, SHA-256, folder
  curl -fsSL "$1" -o "$temp/package.tgz"
  echo "$2  $temp/package.tgz" | shasum -a 256 -c -
  mkdir -p "$3"
  tar xzf "$temp/package.tgz" -C "$3"
}
get() { # address, SHA-256, target folder, files
  unpack "$1" "$2" "$temp/files"
  mkdir -p "$lib/$3"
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

# age and what it is built on, put together in one file. The licences are in its first lines.
modules="$temp/age/node_modules"
part() { # address, SHA-256, name
  unpack "$1" "$2" "$temp/part"
  mkdir -p "$(dirname "$modules/$3")"
  mv "$temp/part/package" "$modules/$3"
}
npm=https://registry.npmjs.org
part $npm/age-encryption/-/age-encryption-0.4.0.tgz 8b0abb1a9a17b889d789cd352646421cc2b06bdd13fe1f50690f153049a46a27 age-encryption
part $npm/@noble/ciphers/-/ciphers-2.5.0.tgz 4a3951c6f4522be9589dea91bd483486692286b739bd672a53bb2dec77f9c69f @noble/ciphers
part $npm/@noble/curves/-/curves-2.5.2.tgz 3ff0c93cd8d47161526abf152a3fbdb6abb1aa1ae93b7dd81823c7748fbaf8e1 @noble/curves
part $npm/@noble/hashes/-/hashes-2.5.1.tgz 18479df876992847d34781934b9a516afe86288718e34b7b320fbb02a01254ce @noble/hashes
part $npm/@noble/post-quantum/-/post-quantum-0.8.2.tgz 57000a3f7d9af854150103f60112234d3e2bafb748d46054edff93bcadbb5a92 @noble/post-quantum
part $npm/@scure/base/-/base-2.5.1.tgz ff986aba579c1677f5554c3dd22d2b95fbbb55aafac5b9d11de928ee3da450b7 @scure/base
part $npm/esbuild-wasm/-/esbuild-wasm-0.28.2.tgz 61594de12ce998652be2aa0ab72dda54bfa49407fb37ee3464468a2aac306baa esbuild-wasm
mkdir -p "$lib/age-0.4.0"
echo "export * from 'age-encryption'" > "$temp/age/entry.js"
(cd "$temp/age" && node node_modules/esbuild-wasm/bin/esbuild entry.js --bundle --minify --format=esm --target=es2022 --legal-comments=none --outfile=bundle.js)
{
  echo '/*'
  for name in age-encryption @noble/ciphers @noble/curves @noble/hashes @noble/post-quantum @scure/base; do echo "$name"; cat "$modules/$name/LICENSE"; echo; done
  echo '*/'
  cat "$temp/age/bundle.js"
} > "$lib/age-0.4.0/age.js"
