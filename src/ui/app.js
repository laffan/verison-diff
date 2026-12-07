import { diffDocuments } from '../engine/index.js';
import { renderSide, linkedSentences } from './render.js';
import { createScrollSync, contentBox } from './scroll-sync.js';
import { pickTextFile, readFile } from '../platform/files.js';
import * as storage from '../platform/storage.js';
import { SAMPLE } from './sample.js';

const SIDES = ['left', 'right'];
const DEFAULT_NAMES = { left: 'Original', right: 'Revised' };

const $ = (sel) => document.querySelector(sel);
const ui = {
  stats: $('#stats'),
  mode: $('#mode'),
  swap: $('#swap'),
  sync: $('#sync'),
};
for (const side of SIDES) {
  const pane = $(`.pane[data-side="${side}"]`);
  ui[side] = {
    pane,
    body: pane.querySelector('.pane-body'),
    doc: pane.querySelector('.doc'),
    editor: pane.querySelector('textarea'),
    name: pane.querySelector('.name'),
    open: pane.querySelector('.open'),
  };
}

const saved = storage.load();
const state = {
  left: saved?.left ?? { ...SAMPLE.left },
  right: saved?.right ?? { ...SAMPLE.right },
  mode: 'compare',
  sync: saved?.sync ?? true,
};

let result = null;
let els = { left: [], right: [] };

const scrollSync = createScrollSync(ui.left.body, ui.right.body, anchors);
scrollSync.observe(ui.left.doc);
scrollSync.observe(ui.right.doc);
scrollSync.setEnabled(state.sync);
ui.sync.checked = state.sync;

function persist() {
  storage.save({ left: state.left, right: state.right, sync: state.sync });
}

function compare() {
  result = diffDocuments(state.left.text, state.right.text);
  for (const side of SIDES) els[side] = renderSide(ui[side].doc, result, side);
  renderStats(result.stats);
  scrollSync.refresh();
}

function renderStats(s) {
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
  for (const [cls, n, label] of parts) {
    const item = document.createElement('span');
    item.className = 'stat ' + cls;
    item.textContent = `${n} ${label}`;
    ui.stats.append(item);
  }
}

function renderNames() {
  for (const side of SIDES) ui[side].name.textContent = state[side].name || DEFAULT_NAMES[side];
}

// Sentence anchors for scroll sync: top and bottom of every aligned pair.
function anchors() {
  if (!result || state.mode !== 'compare') return [];
  const lRect = ui.left.body.getBoundingClientRect();
  const rRect = ui.right.body.getBoundingClientRect();
  const points = [];
  for (const op of result.ops) {
    if (op.left.length === 0 || op.right.length === 0) continue;
    const lt = contentBox(els.left[op.left[0]], ui.left.body, lRect);
    const lb = contentBox(els.left[op.left[op.left.length - 1]], ui.left.body, lRect);
    const rt = contentBox(els.right[op.right[0]], ui.right.body, rRect);
    const rb = contentBox(els.right[op.right[op.right.length - 1]], ui.right.body, rRect);
    if (!lt || !lb || !rt || !rb) continue;
    points.push([lt.top, rt.top], [lb.bottom, rb.bottom]);
  }
  return points;
}

// Hover: highlight a sentence and its counterpart(s) on the other side.
let lit = [];
function clearHighlight() {
  for (const el of lit) el.classList.remove('hl');
  lit = [];
}
function highlight(side, index) {
  clearHighlight();
  const linked = linkedSentences(result, side, index);
  for (const s of SIDES) {
    for (const i of linked[s]) {
      const el = els[s][i];
      if (el) { el.classList.add('hl'); lit.push(el); }
    }
  }
}
for (const side of SIDES) {
  const doc = ui[side].doc;
  doc.addEventListener('mouseover', (e) => {
    const s = e.target.closest('.s');
    if (!s) { clearHighlight(); return; }
    if (lit.includes(s)) return;
    highlight(side, Number(s.dataset.i));
  });
  doc.addEventListener('mouseleave', clearHighlight);
}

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
document.fonts?.ready.then(() => scrollSync.refresh());
setMode('compare');
for (const side of SIDES) ui[side].editor.value = state[side].text;
