import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffDocuments } from '../src/engine/index.js';

function summary(r) {
  return r.ops.map((op) => [
    op.type + (op.movedTo !== undefined ? '/moved' : ''),
    op.left.map((i) => r.left.sentences[i].text).join(' | '),
    op.right.map((j) => r.right.sentences[j].text).join(' | '),
  ]);
}

test('identical documents are all equal', () => {
  const t = 'One sentence. Another one.\n\nA third.';
  const r = diffDocuments(t, t);
  assert.ok(r.ops.every((op) => op.type === 'equal'));
  assert.deepEqual(r.stats, { equal: 3, edited: 0, added: 0, removed: 0, moved: 0 });
});

test('rewrapping and extra spaces do not count as changes', () => {
  const r = diffDocuments('A sentence that wraps here. Next.', 'A sentence that\nwraps   here.  Next.');
  assert.ok(r.ops.every((op) => op.type === 'equal'));
});

test('classifies added, removed and edited sentences', () => {
  const left = 'Keep this. The cat sat on the mat today. Delete this sentence entirely please. Keep that.';
  const right = 'Keep this. The black cat sat on the mat. A completely new thought appears. Keep that.';
  assert.deepEqual(summary(diffDocuments(left, right)), [
    ['equal', 'Keep this.', 'Keep this.'],
    ['edited', 'The cat sat on the mat today.', 'The black cat sat on the mat.'],
    ['removed', 'Delete this sentence entirely please.', ''],
    ['added', '', 'A completely new thought appears.'],
    ['equal', 'Keep that.', 'Keep that.'],
  ]);
});

test('edited pairs carry a word diff that reproduces both sentences', () => {
  const r = diffDocuments('The quick brown fox jumps over the lazy dog.', 'A quick brown fox leapt over the sleeping dog.');
  const op = r.ops[0];
  assert.equal(op.type, 'edited');
  assert.equal(op.words.left[0].map((s) => s.text).join(''), 'The quick brown fox jumps over the lazy dog.');
  assert.equal(op.words.right[0].map((s) => s.text).join(''), 'A quick brown fox leapt over the sleeping dog.');
  const del = op.words.left[0].filter((s) => s.type === 'del').map((s) => s.text);
  const ins = op.words.right[0].filter((s) => s.type === 'ins').map((s) => s.text);
  assert.deepEqual(del, ['The', 'jumps', 'lazy']);
  assert.deepEqual(ins, ['A', 'leapt', 'sleeping']);
});

test('a sentence split in two is one edit, not an edit plus an addition', () => {
  const r = diffDocuments(
    'Intro. The report was late because the printer broke and nobody could fix it. Outro.',
    'Intro. The report was late because the printer broke. Nobody could fix it. Outro.',
  );
  assert.deepEqual(summary(r)[1], [
    'edited',
    'The report was late because the printer broke and nobody could fix it.',
    'The report was late because the printer broke. | Nobody could fix it.',
  ]);
  assert.equal(r.stats.added, 0);
});

test('two sentences merged into one is one edit', () => {
  const r = diffDocuments(
    'We left early. The roads were empty. It was quiet.',
    'We left early and the roads were empty. It was quiet.',
  );
  assert.deepEqual(summary(r)[0], ['edited', 'We left early. | The roads were empty.', 'We left early and the roads were empty.']);
});

test('a new sentence next to an edit is not absorbed into it', () => {
  const r = diffDocuments(
    'Start. The meeting moved to Thursday afternoon. End.',
    'Start. The meeting moved to Friday afternoon. Bring snacks for everyone. End.',
  );
  assert.deepEqual(summary(r).slice(1, 3), [
    ['edited', 'The meeting moved to Thursday afternoon.', 'The meeting moved to Friday afternoon.'],
    ['added', '', 'Bring snacks for everyone.'],
  ]);
});

test('unrelated sentences are not paired', () => {
  const r = diffDocuments('Apples grow on trees in the orchard.', 'Quantum computers use qubits for calculation.');
  assert.deepEqual(r.ops.map((op) => op.type), ['removed', 'added']);
});

test('a sentence moved elsewhere is linked both ways', () => {
  const left = 'Alpha comes first in line. Beta follows closely behind. Gamma is the last one here.';
  const right = 'Beta follows closely behind. Gamma is the last one here. Alpha comes first in line.';
  const r = diffDocuments(left, right);
  const moved = r.ops.filter((op) => op.movedTo !== undefined);
  assert.equal(moved.length, 2);
  for (const op of moved) assert.equal(r.ops[op.movedTo].movedTo, r.ops.indexOf(op));
  assert.equal(r.stats.moved, 1);
  assert.equal(r.stats.added, 0);
  assert.equal(r.stats.removed, 0);
});

test('every sentence belongs to exactly one op, in order', () => {
  const left = 'A one. B two. C three. D four.\n\nE five. F six.';
  const right = 'A one. B two changed. X new. D four.\n\nF six. G seven.';
  const r = diffDocuments(left, right);
  for (const side of ['left', 'right']) {
    const seen = r.ops.flatMap((op) => op[side]);
    assert.deepEqual(seen, r[side].sentences.map((s) => s.index));
    const map = side === 'left' ? r.leftOp : r.rightOp;
    assert.ok([...map].every((k) => k >= 0));
  }
});

test('empty documents', () => {
  assert.deepEqual(diffDocuments('', '').ops, []);
  assert.deepEqual(diffDocuments('', 'New text.').ops.map((o) => o.type), ['added']);
  assert.deepEqual(diffDocuments('Old text.', '').ops.map((o) => o.type), ['removed']);
});

test('large documents diff quickly', () => {
  const para = (n) => `Paragraph ${n} opens with a plain sentence. It continues with a second thought about item ${n}. A third line closes number ${n}.`;
  const left = Array.from({ length: 1500 }, (_, i) => para(i)).join('\n\n');
  const rightParas = Array.from({ length: 1500 }, (_, i) => para(i));
  for (let i = 0; i < 1500; i += 37) rightParas[i] = rightParas[i].replace('second thought', 'different idea');
  rightParas.splice(700, 0, 'An inserted paragraph that was not there before.');
  const start = performance.now();
  const r = diffDocuments(left, rightParas.join('\n\n'));
  const ms = performance.now() - start;
  assert.equal(r.stats.edited, 41);
  assert.equal(r.stats.added, 1);
  assert.ok(ms < 3000, `took ${ms}ms`);
});
