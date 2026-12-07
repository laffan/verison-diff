import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lcsPairs, lcsLength } from '../src/engine/lcs.js';

function rand(n, alphabet) {
  return Array.from({ length: n }, () => Math.floor(Math.random() * alphabet));
}

test('lcsPairs agrees with the DP length and returns a valid matching', () => {
  for (let t = 0; t < 2000; t++) {
    const a = rand(Math.floor(Math.random() * 40), 1 + Math.floor(Math.random() * 6));
    const b = rand(Math.floor(Math.random() * 40), 1 + Math.floor(Math.random() * 6));
    const pairs = lcsPairs(a, b);
    assert.equal(pairs.length, lcsLength(a, b));
    for (let k = 0; k < pairs.length; k++) {
      const [i, j] = pairs[k];
      assert.equal(a[i], b[j]);
      if (k > 0) {
        assert.ok(i > pairs[k - 1][0] && j > pairs[k - 1][1], 'pairs must be increasing');
      }
    }
  }
});

test('lcsPairs handles empty and identical inputs', () => {
  assert.deepEqual(lcsPairs([], [1, 2]), []);
  assert.deepEqual(lcsPairs([1, 2], []), []);
  assert.deepEqual(lcsPairs([1, 2, 3], [1, 2, 3]), [[0, 0], [1, 1], [2, 2]]);
});

test('lcsPairs is fast on long, similar sequences', () => {
  const a = Array.from({ length: 50000 }, (_, i) => i % 1013);
  const b = a.slice();
  b.splice(1000, 50);
  b.splice(30000, 0, -1, -2, -3);
  const start = performance.now();
  assert.equal(lcsPairs(a, b).length, 49950);
  assert.ok(performance.now() - start < 1000);
});
