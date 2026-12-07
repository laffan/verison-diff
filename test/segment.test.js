import { test } from 'node:test';
import assert from 'node:assert/strict';
import { segment } from '../src/engine/segment.js';

const texts = (t) => segment(t).sentences.map((s) => s.text);

test('splits on sentence punctuation', () => {
  assert.deepEqual(texts('One. Two! Three? Four'), ['One.', 'Two!', 'Three?', 'Four']);
});

test('keeps abbreviations, initials, decimals and acronyms together', () => {
  assert.deepEqual(
    texts('Dr. Smith paid $3.50, e.g. for tea. J. R. R. Tolkien lived in the U.K. for years. See Fig. 2 and p. 14.'),
    ['Dr. Smith paid $3.50, e.g. for tea.', 'J. R. R. Tolkien lived in the U.K. for years.', 'See Fig. 2 and p. 14.'],
  );
});

test('handles quotes and closing brackets after the terminator', () => {
  assert.deepEqual(
    texts('"Yes," she said. "It was." (Really.) Then it ended.'),
    ['"Yes," she said.', '"It was."', '(Really.)', 'Then it ended.'],
  );
});

test('ellipsis followed by lowercase continues the sentence', () => {
  assert.deepEqual(texts('He paused... then left. Fine.'), ['He paused... then left.', 'Fine.']);
});

test('paragraphs split on blank lines; soft wraps stay inside a sentence', () => {
  const doc = segment('First line\nwraps here. Second.\n\n\nNew paragraph.');
  assert.equal(doc.paragraphs.length, 2);
  assert.deepEqual(doc.sentences.map((s) => [s.para, s.text]), [
    [0, 'First line\nwraps here.'],
    [0, 'Second.'],
    [1, 'New paragraph.'],
  ]);
});

test('list items and headings are their own sentences', () => {
  assert.deepEqual(texts('# Title\nIntro text\n- one\n- two'), ['# Title', 'Intro text', '- one', '- two']);
});

test('offsets point into the normalized text', () => {
  const doc = segment('A b.\r\n\r\nC d.');
  for (const s of doc.sentences) assert.equal(doc.text.slice(s.start, s.end), s.text);
  assert.equal(doc.text.includes('\r'), false);
});

test('empty input', () => {
  assert.deepEqual(segment('').sentences, []);
  assert.deepEqual(segment('   \n\n  ').paragraphs, []);
});
