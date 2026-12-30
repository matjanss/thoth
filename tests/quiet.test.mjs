import test from 'node:test';
import assert from 'node:assert/strict';
import { silenceMeter } from '../site/quiet.js';

// Levels for a number of seconds, with `rate` per second. `level` gets the time.
function run(meter, from, to, level, rate = 10) {
  let silent;
  for (let i = from * rate; i < to * rate; i++) silent = meter(level(i / rate, i), i / rate);
  return silent;
}
const noise = (base) => (_, i) => base * (1 + 0.4 * Math.sin(i * 7.3));
const talk = (base, loud) => (t, i) => (Math.sin(t * 2.1) > -0.2 && i % 3 ? loud * (0.5 + 0.5 * Math.abs(Math.sin(i * 3.7))) : base);

test('talking is no silence, soft or loud, also with few measurements in a background tab', () => {
  for (const rate of [10, 2]) {
    assert.ok(run(silenceMeter(), 0, 600, talk(0.002, 0.03), rate) < 20);
    assert.ok(run(silenceMeter(), 0, 600, talk(0.02, 0.3), rate) < 20);
  }
});

test('a quiet and a noisy room without talk are silent', () => {
  assert.ok(run(silenceMeter(), 0, 600, noise(0.002)) > 580);
  assert.ok(run(silenceMeter(), 0, 600, noise(0.05)) > 580);
  assert.ok(run(silenceMeter(), 0, 600, () => 0) > 580);
});

test('it counts from the last talk, a slamming door changes nothing, and it can start again', () => {
  const meter = silenceMeter();
  run(meter, 0, 120, talk(0.003, 0.2));
  const silent = run(meter, 120, 420, (t, i) => (i === 2000 ? 0.9 : 0.003));
  assert.ok(silent > 280 && silent <= 310, String(silent));
  meter.reset(420);
  assert.ok(run(meter, 420, 430, () => 0.003) <= 10);
});
