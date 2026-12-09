import { diffDocuments } from '../engine/index.js';
import { renderSide, renderMirror, opKind } from './render.js';
import { linkedAcross } from './links.js';
import { createScrollSync, contentBox } from './scroll-sync.js';
import { pickTextFile, readFile } from '../platform/files.js';
import * as storage from '../platform/storage.js';
import { SAMPLE } from './sample.js';

const SIDES = ['left', 'right'];
const PANES = ['left', 'right', 'draft'];
const DEFAULT_NAMES = { left: 'Original', right: 'Revised' };

const $ = (sel) => document.querySelector(sel);
const ui = {
  stats: $('#stats'),
  mode: $('#mode'),
  swap: $('#swap'),
  sync: $('#sync'),
  draftToggle: $('#draft-toggle'),
};
for (const side of SIDES) {
  const pane = $(`.pane[data-side="${side}"]`);
  ui[side] = {
    pane,
    body: pane.querySelector('.pane-body'),
    doc: pane.querySelector('.doc'),
    editor: pane.querySelector('.editor'),
    name: pane.querySelector('.name'),
    open: pane.querySelector('.open'),
  };
}
{
  const pane = $('.pane[data-side="draft"]');
  ui.draft = {
    pane,
    body: pane.querySelector('.pane-body'),
    mirror: pane.querySelector('.draft-mirror'),
    input: pane.querySelector('.draft-input'),
    copy: pane.querySelector('.copy'),
    reset: pane.querySelector('.reset'),
  };
}

const saved = storage.load();
const state = {
  left: saved?.left ?? { ...SAMPLE.left },
  right: saved?.right ?? { ...SAMPLE.right },
  // Working copy of the revised text. `source` is the text it was copied from,
  // so an untouched draft can follow the revised text when that changes.
  draft: saved?.draft ?? null,
  draftOpen: saved?.draftOpen ?? false,
  mode: 'compare',
  sync: saved?.sync ?? true,
  filter: null,
};

let result = null; // left vs right
let draftResult = null; // right vs draft
const els = { left: [], right: [], draft: [] };

const scrollSync = createScrollSync(PANES.map((p) => ui[p].body), anchors);
scrollSync.observe(ui.left.doc);
scrollSync.observe(ui.right.doc);
scrollSync.observe(ui.draft.mirror);
scrollSync.setEnabled(state.sync);
ui.sync.checked = state.sync;

function persist() {
  storage.save({
    left: state.left,
    right: state.right,
    draft: state.draft,
    draftOpen: state.draftOpen,
    sync: state.sync,
  });
}

function compare() {
  result = diffDocuments(state.left.text, state.right.text);
  state.filter = null;
  followRevised();
  renderDiff();
  renderDraft();
  renderStats();
  scrollSync.reset();
  scrollSync.refresh();
}

function renderDiff() {
  clearHighlight();
  for (const side of SIDES) els[side] = renderSide(ui[side].doc, result, side, state.filter);
  levelCrops();
}

// In the "edited" view both columns hold the same pairs, so start each crop
// level with its counterpart (the same sentence often wraps differently).
function levelCrops() {
  if (state.filter !== 'ed' || state.mode !== 'compare') return;
  for (const side of SIDES) for (const p of ui[side].doc.children) p.style.paddingTop = '';
  for (const op of result.ops) {
    if (opKind(op) !== 'ed') continue;
    const l = els.left[op.left[0]];
    const r = els.right[op.right[0]];
    const lr = l?.getClientRects()[0];
    const rr = r?.getClientRects()[0];
    if (!lr || !rr) continue;
    const d = (rr.top - ui.right.body.getBoundingClientRect().top + ui.right.body.scrollTop)
      - (lr.top - ui.left.body.getBoundingClientRect().top + ui.left.body.scrollTop);
    if (Math.abs(d) < 0.5) continue;
    const el = d > 0 ? l : r;
    const p = el.parentElement;
    if (p.firstChild !== el) continue; // mid-crop: no room to pad
    p.style.paddingTop = `${(parseFloat(p.style.paddingTop) || 0) + Math.abs(d)}px`;
  }
}
let levelTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(levelTimer);
  levelTimer = setTimeout(levelCrops, 120);
});

function renderStats() {
  const s = result.stats;
  const parts = [
    ['ed', s.edited, 'edited'],
    ['ad', s.added, 'added'],
    ['rm', s.removed, 'removed'],
    ['mv', s.moved, 'moved'],
  ].filter(([, n]) => n > 0);
  ui.stats.replaceChildren();
  if (parts.length === 0) {
    ui.stats.textContent = result.left.sentences.length ? 'No differences' : '';
    return;
  }
  for (const [kind, n, label] of parts) {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'stat ' + kind;
    item.dataset.kind = kind;
    item.textContent = `${n} ${label}`;
    item.title = `Show only ${label} sentences`;
    item.setAttribute('aria-pressed', String(state.filter === kind));
    ui.stats.append(item);
  }
}

function renderNames() {
  for (const side of SIDES) ui[side].name.textContent = state[side].name || DEFAULT_NAMES[side];
}

// Anchors for scroll sync: top and bottom of every aligned sentence pair.
// Pair 0 links left and right, pair 1 links right and the draft.
function anchors(pair) {
  if (state.mode !== 'compare') return [];
  const res = pair === 0 ? result : draftResult;
  const [a, b] = pair === 0 ? ['left', 'right'] : ['right', 'draft'];
  if (!res) return [];
  const aRect = ui[a].body.getBoundingClientRect();
  const bRect = ui[b].body.getBoundingClientRect();
  const points = [];
  for (const op of res.ops) {
    if (op.left.length === 0 || op.right.length === 0) continue;
    const at = contentBox(els[a][op.left[0]], ui[a].body, aRect);
    const ab = contentBox(els[a][op.left[op.left.length - 1]], ui[a].body, aRect);
    const bt = contentBox(els[b][op.right[0]], ui[b].body, bRect);
    const bb = contentBox(els[b][op.right[op.right.length - 1]], ui[b].body, bRect);
    if (!at || !ab || !bt || !bb) continue;
    points.push([at.top, bt.top], [ab.bottom, bb.bottom]);
  }
  return points;
}

// Hover: highlight a sentence and its counterparts in the other columns.
let lit = [];
function clearHighlight() {
  for (const el of lit) el.classList.remove('hl');
  lit = [];
}
function highlight(pane, index) {
  clearHighlight();
  const linked = linkedAcross(result, draftResult, pane, index);
  for (const p of PANES) {
    for (const i of linked[p]) {
      const el = els[p][i];
      if (el) { el.classList.add('hl'); lit.push(el); }
    }
  }
}
function hover(pane, s) {
  if (!s) { clearHighlight(); return; }
  if (lit.includes(s)) return;
  highlight(pane, Number(s.dataset.i));
}

// Click: line the clicked sentence up with its counterparts.
function alignOn(pane, el, { animate = true } = {}) {
  const body = ui[pane].body;
  const box = contentBox(el, body);
  if (!box) return;
  const linked = linkedAcross(result, draftResult, pane, Number(el.dataset.i), { moves: false });
  const targets = PANES.map((p) => {
    if (p === pane) return null;
    let top = null;
    for (const i of linked[p]) {
      const b = contentBox(els[p][i], ui[p].body);
      if (b && (top === null || b.top < top)) top = b.top;
    }
    return top;
  });
  scrollSync.align(PANES.indexOf(pane), box.top, targets, { animate });
}

// Filtering by kind of change. Leaving a filter keeps `el` (a sentence in
// `pane`) where it is on screen and lines the other columns up with it.
function setFilter(kind, keep = null) {
  const before = keep ? viewportTop(keep.pane, keep.el) : 0;
  state.filter = kind;
  renderDiff();
  renderStats();
  scrollSync.reset();
  if (keep) {
    const el = keep.pane === 'draft' ? keep.el : els[keep.pane][Number(keep.el.dataset.i)];
    const box = el && contentBox(el, ui[keep.pane].body);
    if (box) {
      ui[keep.pane].body.scrollTop = box.top - before;
      alignOn(keep.pane, el, { animate: false });
    }
  } else {
    for (const side of SIDES) ui[side].body.scrollTop = 0;
    if (state.draftOpen) ui.draft.body.scrollTop = 0;
  }
  scrollSync.refresh();
}
function viewportTop(pane, el) {
  const box = contentBox(el, ui[pane].body);
  return box ? box.top - ui[pane].body.scrollTop : 0;
}
function firstVisible(side) {
  const body = ui[side].body;
  const rect = body.getBoundingClientRect();
  for (const el of els[side]) {
    if (!el) continue;
    const box = contentBox(el, body, rect);
    if (box && box.bottom > body.scrollTop) return el;
  }
  return null;
}

ui.stats.addEventListener('click', (e) => {
  const button = e.target.closest('.stat');
  if (!button || state.mode !== 'compare') return;
  const kind = button.dataset.kind;
  if (state.filter === kind) {
    const side = SIDES[scrollSync.lead] ?? 'right';
    const el = firstVisible(side) ?? firstVisible(side === 'left' ? 'right' : 'left');
    const pane = el && els.left.includes(el) ? 'left' : 'right';
    setFilter(null, el ? { pane, el } : null);
  } else {
    setFilter(kind);
  }
});

function onSentenceClick(pane, el) {
  if (state.mode !== 'compare') return;
  if (state.filter) setFilter(null, { pane, el });
  else alignOn(pane, el);
}

for (const side of SIDES) {
  const doc = ui[side].doc;
  doc.addEventListener('mouseover', (e) => hover(side, e.target.closest('.s')));
  doc.addEventListener('mouseleave', clearHighlight);
  doc.addEventListener('click', (e) => {
    if (!window.getSelection().isCollapsed) return; // selecting text, not clicking
    const s = e.target.closest('.s');
    if (s) onSentenceClick(side, s);
  });
}

// Draft column: a textarea over a mirror of the same text, split into
// sentence spans, which gives the hover highlight and the scroll anchors.
function draftSentenceAt(x, y) {
  const { input } = ui.draft;
  input.style.pointerEvents = 'none';
  const el = document.elementFromPoint(x, y);
  input.style.pointerEvents = '';
  return el?.closest('.draft-mirror .s') ?? null;
}

function freshDraft() {
  return { text: state.right.text, source: state.right.text };
}

// An untouched draft follows the revised text; an edited one is kept.
function followRevised() {
  if (state.draft && state.draft.text === state.draft.source && state.draft.source !== state.right.text) {
    state.draft = freshDraft();
    persist();
  }
}

function renderDraft() {
  if (!state.draftOpen) {
    draftResult = null;
    els.draft = [];
    return;
  }
  if (!state.draft) state.draft = freshDraft();
  const { input, mirror } = ui.draft;
  if (input.value !== state.draft.text) input.value = state.draft.text;
  draftResult = diffDocuments(state.right.text, state.draft.text);
  clearHighlight();
  els.draft = renderMirror(mirror, draftResult.right);
}

function setDraftOpen(open) {
  state.draftOpen = open;
  document.body.dataset.draft = open ? 'on' : 'off';
  ui.draft.pane.hidden = !open;
  ui.draftToggle.setAttribute('aria-pressed', String(open));
  renderDraft();
  persist();
  levelCrops(); // the columns changed width
  if (open) {
    // Start level with the revised column.
    ui.draft.body.scrollTop = 0;
    const el = firstVisible('right');
    if (el && state.mode === 'compare') alignOn('right', el, { animate: false });
  }
  scrollSync.refresh();
}

let draftSaveTimer = 0;
ui.draft.input.addEventListener('input', () => {
  state.draft.text = ui.draft.input.value;
  renderDraft();
  clearTimeout(draftSaveTimer);
  draftSaveTimer = setTimeout(persist, 400);
});
// The textarea is as tall as its text; it should never scroll by itself.
ui.draft.input.addEventListener('scroll', () => { ui.draft.input.scrollTop = 0; });

let hoverFrame = 0;
ui.draft.input.addEventListener('mousemove', (e) => {
  cancelAnimationFrame(hoverFrame);
  const { clientX, clientY } = e;
  hoverFrame = requestAnimationFrame(() => hover('draft', draftSentenceAt(clientX, clientY)));
});
ui.draft.input.addEventListener('mouseleave', () => {
  cancelAnimationFrame(hoverFrame);
  clearHighlight();
});
ui.draft.input.addEventListener('click', (e) => {
  const { input } = ui.draft;
  if (input.selectionStart !== input.selectionEnd) return;
  const s = draftSentenceAt(e.clientX, e.clientY);
  if (s) onSentenceClick('draft', s);
});

ui.draft.copy.addEventListener('click', async () => {
  const text = ui.draft.input.value;
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Older webviews: copy through a selection.
    const { input } = ui.draft;
    const [start, end] = [input.selectionStart, input.selectionEnd];
    input.select();
    ok = document.execCommand('copy');
    input.setSelectionRange(start, end);
  }
  ui.draft.copy.textContent = ok ? 'Copied' : 'Copy failed';
  setTimeout(() => { ui.draft.copy.textContent = 'Copy'; }, 1400);
});

ui.draft.reset.addEventListener('click', () => {
  const edited = state.draft && state.draft.text !== state.right.text;
  if (edited && !window.confirm('Replace the draft with the revised text? Your edits to the draft will be lost.')) return;
  state.draft = freshDraft();
  renderDraft();
  persist();
  scrollSync.refresh();
});

ui.draftToggle.addEventListener('click', () => setDraftOpen(!state.draftOpen));

// Edit / compare modes.
function setMode(mode) {
  if (mode === 'compare' && state.mode === 'edit') {
    for (const side of SIDES) state[side].text = ui[side].editor.value;
    persist();
  }
  state.mode = mode;
  document.body.dataset.mode = mode;
  ui.mode.textContent = mode === 'edit' ? 'Compare' : 'Edit';
  if (mode === 'edit') {
    state.filter = null;
    for (const side of SIDES) {
      const ed = ui[side].editor;
      ed.value = state[side].text;
      ed.setSelectionRange(0, 0);
      ed.scrollTop = 0;
    }
    ui.stats.replaceChildren();
    ui.left.editor.focus({ preventScroll: true });
  } else {
    compare();
  }
}

function setDocument(side, { name, text }) {
  state[side] = { name, text };
  ui[side].editor.value = text;
  renderNames();
  persist();
  if (state.mode === 'compare') compare();
}

ui.mode.addEventListener('click', () => setMode(state.mode === 'edit' ? 'compare' : 'edit'));
ui.swap.addEventListener('click', () => {
  if (state.mode === 'edit') for (const side of SIDES) state[side].text = ui[side].editor.value;
  [state.left, state.right] = [state.right, state.left];
  for (const side of SIDES) ui[side].editor.value = state[side].text;
  renderNames();
  persist();
  if (state.mode === 'compare') compare();
});
ui.sync.addEventListener('change', () => {
  state.sync = ui.sync.checked;
  scrollSync.setEnabled(state.sync);
  persist();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && state.mode === 'edit') {
    e.preventDefault();
    setMode('compare');
  }
});

for (const side of SIDES) {
  const { pane, open } = ui[side];
  open.addEventListener('click', async () => {
    const file = await pickTextFile();
    if (file) setDocument(side, file);
  });
  pane.addEventListener('dragover', (e) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    e.preventDefault();
    pane.classList.add('drop');
  });
  pane.addEventListener('dragleave', (e) => {
    if (!pane.contains(e.relatedTarget)) pane.classList.remove('drop');
  });
  pane.addEventListener('drop', async (e) => {
    pane.classList.remove('drop');
    const file = e.dataTransfer.files[0];
    if (!file) return;
    e.preventDefault();
    setDocument(side, await readFile(file));
  });
}

renderNames();
document.body.dataset.draft = state.draftOpen ? 'on' : 'off';
ui.draft.pane.hidden = !state.draftOpen;
ui.draftToggle.setAttribute('aria-pressed', String(state.draftOpen));
document.fonts?.ready.then(() => scrollSync.refresh());
setMode('compare');
for (const side of SIDES) ui[side].editor.value = state[side].text;
