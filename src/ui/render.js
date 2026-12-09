// Renders one side of a DiffResult into a container, sentence by sentence,
// keeping the document's own text and whitespace.

const CLASS = { equal: 'eq', edited: 'ed', removed: 'rm', added: 'ad' };
const LABEL = { ed: 'edited', ad: 'added', rm: 'removed', mv: 'moved' };

/** The kind of change an op shows as: 'eq', 'ed', 'ad', 'rm' or 'mv'. */
export function opKind(op) {
  return op.movedTo !== undefined ? 'mv' : CLASS[op.type];
}

/**
 * @param {HTMLElement} container
 * @param {import('../engine/align.js').DiffResult} result
 * @param {'left' | 'right'} side
 * @param {null | 'ed' | 'ad' | 'rm' | 'mv'} [filter] show only this kind of
 *   sentence, with a divider wherever other text was left out
 * @returns {HTMLElement[]} the span for each sentence index (missing if filtered out)
 */
export function renderSide(container, result, side, filter = null) {
  const doc = result[side];
  const opOf = side === 'left' ? result.leftOp : result.rightOp;
  const els = new Array(doc.sentences.length);
  const frag = document.createDocumentFragment();

  let p = null;
  let para = -1;
  let cursor = -1;
  let skipped = false;
  let shown = 0;

  for (const paragraph of doc.paragraphs) {
    for (const si of paragraph.sentences) {
      const s = doc.sentences[si];
      const op = result.ops[opOf[si]];
      if (filter && opKind(op) !== filter) { skipped = true; continue; }

      if (p && skipped) {
        const gap = document.createElement('div');
        gap.className = 'crop-gap';
        gap.setAttribute('role', 'separator');
        frag.append(gap);
        p = null;
      }
      if (!p || para !== paragraph.index) {
        p = document.createElement('p');
        p.className = 'para';
        frag.append(p);
        para = paragraph.index;
        cursor = -1;
      }
      if (cursor >= 0 && s.start > cursor) p.append(doc.text.slice(cursor, s.start));
      cursor = s.end;
      skipped = false;
      shown++;

      const span = document.createElement('span');
      span.className = 's ' + CLASS[op.type] + (op.movedTo !== undefined ? ' mv' : '');
      span.dataset.i = String(si);
      if (op.movedTo !== undefined) span.title = 'Moved';

      if (op.words) {
        const k = (side === 'left' ? op.left : op.right).indexOf(si);
        for (const seg of op.words[side][k]) {
          if (seg.type === 'equal') span.append(seg.text);
          else {
            const w = document.createElement('span');
            w.className = seg.type === 'del' ? 'w-del' : 'w-ins';
            w.textContent = seg.text;
            span.append(w);
          }
        }
      } else {
        span.textContent = s.text;
      }
      els[si] = span;
      p.append(span);
    }
  }

  if (shown === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = doc.sentences.length === 0
      ? 'Nothing here yet. Open a file, drop one here, or press Edit to paste text.'
      : `No ${LABEL[filter]} sentences in this version.`;
    frag.append(empty);
  }

  container.replaceChildren(frag);
  return els;
}

/**
 * Renders plain text with each sentence in a span, character for character,
 * for the layer under the draft's textarea. No change colours.
 * @param {HTMLElement} container
 * @param {import('../engine/segment.js').SegmentedDoc} doc
 * @returns {HTMLElement[]} the span for each sentence index
 */
export function renderMirror(container, doc) {
  const els = new Array(doc.sentences.length);
  const frag = document.createDocumentFragment();
  let cursor = 0;
  for (const s of doc.sentences) {
    if (s.start > cursor) frag.append(doc.text.slice(cursor, s.start));
    const span = document.createElement('span');
    span.className = 's';
    span.dataset.i = String(s.index);
    span.textContent = s.text;
    frag.append(span);
    els[s.index] = span;
    cursor = s.end;
  }
  // A zero-width space keeps a trailing newline's empty line, as a textarea shows it.
  frag.append(doc.text.slice(cursor) + '​');
  container.replaceChildren(frag);
  return els;
}
