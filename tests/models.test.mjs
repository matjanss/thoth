import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPEAKERS, SPEECH, storedModels } from '../site/models.js';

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
