const test = require('node:test');
const assert = require('node:assert/strict');
const ED = require('../src/core.js');

const KINDS = ['healthy', 'imbalance', 'misalign', 'bearing', 'blade', 'combustion'];
const RATES = [16000, 22050, 44100, 48000];
const SEEDS = [3, 11, 29];

for (const kind of KINDS) {
  test(`diagnoses simulated "${kind}" at every sample rate`, () => {
    for (const sr of RATES) {
      for (const seed of SEEDS) {
        const r = ED.analyze(ED.synth(kind, sr, 3, seed), sr);
        assert.equal(r.verdict, kind, `sr=${sr} seed=${seed} got ${r.verdict}`);
        assert.ok(r.scores[kind] > 0.5, `confidence ${r.scores[kind].toFixed(2)} at sr=${sr}`);
      }
    }
  });
}

test('scores form a probability distribution', () => {
  const r = ED.analyze(ED.synth('healthy', 22050, 3, 5), 22050);
  const sum = Object.values(r.scores).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test('finds shaft speed and blade-pass tone', () => {
  const r = ED.analyze(ED.synth('healthy', 44100, 3, 9), 44100);
  assert.ok(Math.abs(r.feat.f1 - ED.F1) < ED.F1 * 0.06, `f1=${r.feat.f1}`);
  assert.ok(Math.abs(r.feat.bpf - ED.F1 * ED.BLADES) < ED.F1 * ED.BLADES * 0.06, `bpf=${r.feat.bpf}`);
});

test('handles silence and very short clips without throwing', () => {
  assert.doesNotThrow(() => ED.analyze(new Float32Array(22050), 22050));
  assert.doesNotThrow(() => ED.analyze(new Float32Array(1000), 22050));
});
