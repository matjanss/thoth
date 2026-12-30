import test from 'node:test';
import assert from 'node:assert/strict';

delete globalThis.BroadcastChannel; // An open one would keep Node running.
const { addRequests, headline, receiptText } = await import('../site/receipt.js');

const requests = [
  { address: 'https://thoth.example/old.js', at: 5 },
  { address: 'https://thoth.example/worker.js', at: 15 },
  { address: 'https://huggingface.co/a/model.onnx?x=1', at: 18 },
  { address: 'https://huggingface.co/a/model.onnx', at: 19 },
];

test('only requests during the work count, and none counts twice', () => {
  const first = addRequests(undefined, requests, 10, 20);
  assert.deepEqual(first.sites, { 'thoth.example': { count: 1, files: ['worker.js'] }, 'huggingface.co': { count: 2, files: ['model.onnx'] } });
  const second = addRequests({ ...first, taken: [{ at: 1, what: 'Copied' }] }, [...requests, { address: 'https://thoth.example/writer.js', at: 30 }], 12, 40);
  assert.equal(second.from, 10);
  assert.equal(second.to, 40);
  assert.equal(second.sites['thoth.example'].count, 2);
  assert.equal(second.sites['huggingface.co'].count, 2);
  assert.equal(second.taken.length, 1);
});

test('the receipt says what happened, also if it should not have', () => {
  const receipt = addRequests(undefined, [...requests, { address: 'https://evil.example/x', at: 16 }], 10, 20);
  assert.equal(headline(receipt), '0 bytes of this meeting sent');
  const text = receiptText({ title: 'Weekly', duration: 60 }, receipt, 'thoth.example');
  assert.match(text, /Requests for files     4/);
  assert.match(text, /thoth\.example: 1, files of Thoth itself/);
  assert.match(text, /huggingface\.co: 2, models/);
  assert.match(text, /evil\.example: 1, not expected/);
  assert.match(text, /Taken out by you\n  Nothing/);
  const leak = addRequests(receipt, [{ content: true, at: 25 }], 10, 30);
  assert.notEqual(headline(leak), headline(receipt));
  assert.doesNotMatch(receiptText({ title: 'Weekly' }, leak, 'thoth.example'), /sent +0 bytes/);
});
