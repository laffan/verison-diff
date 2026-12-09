// Which sentences belong together across the three columns. Pure functions:
// `result` compares left with right, and `draft` (optional) compares right
// with the draft, so its "left" side is the revised text.

/**
 * Sentence indices on each side of one comparison that belong with a sentence.
 * @param {import('../engine/align.js').DiffResult} result
 * @param {'left' | 'right'} side
 * @param {number} index
 * @param {boolean} [moves] also follow a moved sentence to its other end
 */
export function linkedSentences(result, side, index, moves = true) {
  const opOf = side === 'left' ? result.leftOp : result.rightOp;
  const k = opOf[index];
  if (k === undefined || k < 0) return { left: [], right: [] };
  const op = result.ops[k];
  const left = [...op.left];
  const right = [...op.right];
  if (moves && op.movedTo !== undefined) {
    const other = result.ops[op.movedTo];
    left.push(...other.left);
    right.push(...other.right);
  }
  return { left, right };
}

/**
 * Sentences in every column that belong with sentence `index` of `pane`.
 * @param {import('../engine/align.js').DiffResult} result left vs right
 * @param {import('../engine/align.js').DiffResult | null} draft right vs draft
 * @param {'left' | 'right' | 'draft'} pane
 * @param {number} index
 * @param {{ moves?: boolean }} [options]
 * @returns {{ left: Set<number>, right: Set<number>, draft: Set<number> }}
 */
export function linkedAcross(result, draft, pane, index, { moves = true } = {}) {
  const out = { left: new Set(), right: new Set(), draft: new Set() };
  const addMain = (side, i) => {
    const l = linkedSentences(result, side, i, moves);
    for (const x of l.left) out.left.add(x);
    for (const x of l.right) out.right.add(x);
  };

  if (pane === 'draft') {
    out.draft.add(index);
    if (!draft) return out;
    const l = linkedSentences(draft, 'right', index, moves);
    for (const x of l.right) out.draft.add(x);
    for (const j of l.left) addMain('right', j);
  } else {
    addMain(pane, index);
    out[pane].add(index);
  }

  if (draft) {
    for (const j of out.right) {
      for (const x of linkedSentences(draft, 'left', j, moves).right) out.draft.add(x);
    }
  }
  return out;
}
