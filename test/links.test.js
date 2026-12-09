import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffDocuments } from '../src/engine/index.js';
import { linkedAcross } from '../src/ui/links.js';

const left = 'Alpha is first. Beta follows here. Gamma goes away now. Delta is last of all.';
const right = 'Alpha is first. Beta follows right here. Delta is last of all. Epsilon is new.';
const draft = 'Alpha is first. Beta follows right here, too. Delta is last of all. Epsilon is new. Zeta.';

const result = diffDocuments(left, right);
const drafted = diffDocuments(right, draft);
const sets = (o) => ({ left: [...o.left].sort(), right: [...o.right].sort(), draft: [...o.draft].sort() });

test('a left sentence links through the revised text to the draft', () => {
  assert.deepEqual(sets(linkedAcross(result, drafted, 'left', 1)), { left: [1], right: [1], draft: [1] });
  assert.deepEqual(sets(linkedAcross(result, drafted, 'left', 3)), { left: [3], right: [2], draft: [2] });
});

test('removed and added sentences link only where they exist', () => {
  assert.deepEqual(sets(linkedAcross(result, drafted, 'left', 2)), { left: [2], right: [], draft: [] });
  assert.deepEqual(sets(linkedAcross(result, drafted, 'right', 3)), { left: [], right: [3], draft: [3] });
  assert.deepEqual(sets(linkedAcross(result, drafted, 'draft', 4)), { left: [], right: [], draft: [4] });
});

test('a draft sentence links back to the revised and original text', () => {
  assert.deepEqual(sets(linkedAcross(result, drafted, 'draft', 1)), { left: [1], right: [1], draft: [1] });
});

test('without a draft, only the two compared columns link', () => {
  assert.deepEqual(sets(linkedAcross(result, null, 'right', 1)), { left: [1], right: [1], draft: [] });
});

test('moves are followed for hover but can be left out for alignment', () => {
  const a = diffDocuments(
    'One sentence that moves along. Two stays put here. Three also stays.',
    'Two stays put here. Three also stays. One sentence that moves along.',
  );
  assert.deepEqual(sets(linkedAcross(a, null, 'left', 0)), { left: [0], right: [2], draft: [] });
  assert.deepEqual(sets(linkedAcross(a, null, 'left', 0, { moves: false })), { left: [0], right: [], draft: [] });
});
