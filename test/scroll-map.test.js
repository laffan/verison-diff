import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, interpolate, syncedScrollTop } from '../src/ui/scroll-map.js';

test('buildMap keeps only increasing anchors and spans both documents', () => {
  const { xs, ys } = buildMap([[100, 120], [50, 60], [80, 40], [100, 130], [300, 500]], 1000, 2000);
  assert.deepEqual(xs, [0, 50, 100, 300, 1000]);
  assert.deepEqual(ys, [0, 60, 120, 500, 2000]);
});

test('interpolate is linear between anchors and clamps at the ends', () => {
  const xs = [0, 100, 300];
  const ys = [0, 200, 300];
  assert.equal(interpolate(50, xs, ys), 100);
  assert.equal(interpolate(200, xs, ys), 250);
  assert.equal(interpolate(-5, xs, ys), 0);
  assert.equal(interpolate(999, xs, ys), 300);
});

test('syncedScrollTop reaches the top and bottom of the other pane', () => {
  const { xs, ys } = buildMap([[500, 900]], 2000, 3000);
  const src = (scrollTop) => ({ scrollTop, viewport: 400, content: 2000 });
  const dst = { viewport: 400, content: 3000 };
  assert.equal(syncedScrollTop(src(0), dst, xs, ys), 0);
  assert.equal(syncedScrollTop(src(1600), dst, xs, ys), 2600);
});

test('syncedScrollTop lines up an anchor at the moving reference line', () => {
  // Identical layouts map one-to-one.
  const { xs, ys } = buildMap([[400, 400], [900, 900]], 2000, 2000);
  for (const t of [0, 123, 800, 1600]) {
    const v = syncedScrollTop({ scrollTop: t, viewport: 400, content: 2000 }, { viewport: 400, content: 2000 }, xs, ys);
    assert.ok(Math.abs(v - t) < 1e-9);
  }
});

test('syncedScrollTop with nothing to scroll', () => {
  const { xs, ys } = buildMap([], 300, 300);
  assert.equal(syncedScrollTop({ scrollTop: 0, viewport: 400, content: 300 }, { viewport: 400, content: 300 }, xs, ys), 0);
});
