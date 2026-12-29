import assert from 'node:assert/strict';
import { test } from 'node:test';
import { partsOf, SPEAKERS, SPEECH, storedModels, SUMMARIES, summaryFits } from '../site/models.js';

const file = (repo, name, bytes) => ({ url: `https://huggingface.co/${repo}/resolve/main/onnx/${name}`, bytes });

test('the two speech models are told apart', () => {
  const stored = storedModels([
    file(SPEECH.nano.repo, 'encoder_model_q4f16.onnx_data', 290),
    file(SPEECH.nano.repo, 'decoder_model_merged_q4f16.onnx_data', 80),
    file(SPEAKERS.repo, 'model_q4f16.onnx_data', 73),
  ]);
  assert.deepEqual(stored.nano, { bytes: 370, complete: true });
  assert.deepEqual(stored.full, { bytes: 0, complete: false });
  assert.deepEqual(stored.speakers, { bytes: 73, complete: true });
});

test('the full model is only complete with both parts of its encoder', () => {
  const parts = [
    file(SPEECH.full.repo, 'encoder_model_q4.onnx_data', 1073),
    file(SPEECH.full.repo, 'decoder_model_merged_q4.onnx_data', 161),
  ];
  assert.equal(storedModels(parts).full.complete, false);
  assert.equal(storedModels([...parts, file(SPEECH.full.repo, 'encoder_model_q4.onnx_data_1', 1047)]).full.complete, true);
});

test('the summary model is only complete with every part', () => {
  const parts = partsOf(SUMMARIES.gemma).map(({ url, start, end }) => ({ url, bytes: end - start }));
  const total = Object.values(SUMMARIES.gemma.files).reduce((sum, size) => sum + size, 0);
  assert.deepEqual(storedModels(parts).gemma, { bytes: total, complete: true });
  assert.equal(storedModels(parts.slice(1)).gemma.complete, false);
  assert.equal(new Set(parts.map(({ url }) => url)).size, parts.length);
});

test('which devices write summaries', () => {
  const adapter = (size, ...features) => ({ features: new Set(features), limits: { maxBufferSize: size, maxStorageBufferBindingSize: size } });
  const good = adapter(4e9, 'shader-f16');
  assert.equal(summaryFits(SUMMARIES.gemma, { adapter: good, memory: 16 }), 'yes');
  assert.equal(summaryFits(SUMMARIES.gemma, { adapter: good }), 'yes'); // Firefox and Safari don't say.
  assert.equal(summaryFits(SUMMARIES.gemma, { adapter: good, memory: 8 }), 'maybe');
  assert.equal(summaryFits(SUMMARIES.gemma, { adapter: good, memory: 16, mobile: true }), 'no');
  assert.equal(summaryFits(SUMMARIES.gemma, { adapter: adapter(4e9), memory: 16 }), 'no');
  assert.equal(summaryFits(SUMMARIES.gemma, { adapter: adapter(1e8, 'shader-f16'), memory: 16 }), 'no');
  assert.equal(summaryFits(SUMMARIES.gemma, { adapter: null }), 'no');
});
