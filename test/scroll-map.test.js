import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMap, interpolate, referenceOffset, scrollTopFor, alignPanes } from '../src/ui/scroll-map.js';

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

test('referenceOffset is the top at the start, the bottom at the end, fixed between', () => {
  const vp = 400;
  const content = 4000; // max scroll 3600
  assert.equal(referenceOffset(0, vp, content, 0.3), 0);
  assert.equal(referenceOffset(50, vp, content, 0.3), 50);
  for (const t of [120, 500, 1800, 3000, 3300]) assert.equal(referenceOffset(t, vp, content, 0.3), 120);
  assert.equal(referenceOffset(3500, vp, content, 0.3), 300);
  assert.equal(referenceOffset(3600, vp, content, 0.3), 400);
});

test('referenceOffset slides through the viewport for short documents', () => {
  assert.equal(referenceOffset(0, 400, 600, 0.3), 0);
  assert.equal(referenceOffset(100, 400, 600, 0.3), 200);
  assert.equal(referenceOffset(200, 400, 600, 0.3), 400);
  assert.equal(referenceOffset(0, 400, 300, 0.3), 0);
});

test('matching sentences sit at the same height in both panes', () => {
  // Right has 600px more text before the anchor at left 1000 / right 1600.
  const { xs, ys } = buildMap([[1000, 1600], [1100, 1700]], 4000, 4600);
  const vp = 400;
  for (const t of [700, 900, 1000]) {
    const off = referenceOffset(t, vp, 4000, 0.3);
    const ref = interpolate(t + off, xs, ys);
    const other = scrollTopFor(ref, off, vp, 4600);
    // Left content 1000 is at viewport 1000 - t; right content 1600 at 1600 - other.
    if (t + off >= 1000 && t + off <= 1100) assert.ok(Math.abs((1000 - t) - (1600 - other)) < 1e-9);
  }
  // Exactly at the anchor.
  const off = referenceOffset(880, vp, 4000, 0.3);
  assert.equal(off, 120);
  assert.equal(scrollTopFor(interpolate(1000, xs, ys), off, vp, 4600), 1480);
});

test('the map run backwards undoes it, so switching panes does not jump', () => {
  const { xs, ys } = buildMap([[300, 500], [900, 1000], [1500, 2400]], 3000, 3400);
  const vp = 500;
  for (const t of [400, 800, 1600]) {
    const off = referenceOffset(t, vp, 3000, 0.3);
    const right = scrollTopFor(interpolate(t + off, xs, ys), off, vp, 3400);
    const offR = referenceOffset(right, vp, 3400, 0.3);
    const back = scrollTopFor(interpolate(right + offR, ys, xs), offR, vp, 3000);
    assert.ok(Math.abs(back - t) < 1e-6, `${t} -> ${right} -> ${back}`);
  }
});

test('scrollTopFor stays within the pane', () => {
  assert.equal(scrollTopFor(100, 300, 400, 2000), 0);
  assert.equal(scrollTopFor(5000, 100, 400, 2000), 1600);
  assert.equal(scrollTopFor(800, 100, 400, 2000), 700);
  assert.equal(scrollTopFor(800, 100, 400, 300), 0);
});

test('alignPanes keeps the clicked line where it is when every pane can follow', () => {
  const { offset, tops } = alignPanes([1000, 1600, 1500], [3000, 3000, 3000], 250, 0);
  assert.equal(offset, 250);
  assert.deepEqual(tops, [750, 1350, 1250]);
});

test('alignPanes moves the line when another pane cannot scroll that far', () => {
  // The right target is 100px from the top of its document: it can be at most 100px down.
  const { offset, tops } = alignPanes([1000, 100], [3000, 3000], 250, 0);
  assert.equal(offset, 100);
  assert.deepEqual(tops, [900, 0]);
  // Near the end of a pane, the line has to move down instead.
  const end = alignPanes([1000, 2950], [3000, 2800], 50, 0);
  assert.equal(end.offset, 150);
  assert.deepEqual(end.tops, [850, 2800]);
});

test('alignPanes favours the clicked pane when no line suits all', () => {
  const { offset, tops } = alignPanes([1000, 100, 4000], [3000, 3000, 3000], 250, 0);
  assert.equal(offset, 250);
  assert.deepEqual(tops, [750, 0, 3000]);
});
