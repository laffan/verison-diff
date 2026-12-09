// Keeps a chain of scroll containers in step using sentence anchors.
//
// Panes are linked in a chain (left <-> right <-> draft): each neighbouring
// pair has its own anchor map, and a scroll in any pane is carried along the
// chain to the others. The pane the user is working in (pointer, wheel, touch
// or focus) leads; scroll events from the other panes are ours and ignored.
//
// All panes keep the same reading line (a fixed height in the viewport, see
// referenceOffset), so matching sentences sit side by side. Clicking a
// sentence moves that line to where you clicked (align()).
//
// When panes are moved by hand (a click, or scrolling a pane that was not
// leading) the difference from the computed position is kept as a per-pane
// offset that fades out as you scroll, so nothing ever jumps.

import { buildMap, interpolate, referenceOffset, scrollTopFor, alignPanes } from './scroll-map.js';

const DEFAULT_FRACTION = 1 / 3;
const ANIMATION_MS = 260;
const IDENTITY = { xs: [0, 1], ys: [0, 1] };

/**
 * @param {HTMLElement[]} panes scroll containers, in chain order
 * @param {(pair: number) => Array<[number, number]>} getAnchors content-space
 *   [yInPane(pair), yInPane(pair + 1)] points for each neighbouring pair
 */
export function createScrollSync(panes, getAnchors) {
  let maps = panes.slice(1).map(() => IDENTITY);
  let lead = 0;
  let enabled = true;
  let frame = 0;
  let fraction = DEFAULT_FRACTION;
  let residual = panes.map(() => 0);
  let residualLead = -1;
  let lastTop = 0;
  let anim = null;

  panes.forEach((el, i) => {
    for (const type of ['pointerenter', 'pointerdown', 'wheel', 'touchstart', 'focusin']) {
      el.addEventListener(type, () => { lead = i; }, { passive: true });
    }
    for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
      el.addEventListener(type, stopAnimation, { passive: true });
    }
    el.addEventListener('scroll', () => {
      if (enabled && !anim && i === lead) follow(i);
    }, { passive: true });
  });

  const active = (i) => panes[i].clientHeight > 0;
  const maxTop = (i) => Math.max(0, panes[i].scrollHeight - panes[i].clientHeight);

  /** Content offset in every pane that corresponds to offset y in pane i. */
  function refsFrom(i, y) {
    const refs = panes.map(() => null);
    if (!active(i)) return refs;
    refs[i] = y;
    for (let j = i + 1; j < panes.length && active(j); j++) {
      refs[j] = interpolate(refs[j - 1], maps[j - 1].xs, maps[j - 1].ys);
    }
    for (let j = i - 1; j >= 0 && active(j); j--) {
      refs[j] = interpolate(refs[j + 1], maps[j].ys, maps[j].xs);
    }
    return refs;
  }

  function computed(i) {
    const p = panes[i];
    const off = referenceOffset(p.scrollTop, p.clientHeight, p.scrollHeight, fraction);
    return { off, refs: refsFrom(i, p.scrollTop + off) };
  }

  // Record where the other panes are now, relative to where pane i would put them.
  function capture(i) {
    const { off, refs } = computed(i);
    residual = refs.map((r, j) => (r === null || j === i ? 0 : panes[j].scrollTop - (r - off)));
    residualLead = i;
    lastTop = panes[i].scrollTop;
  }

  function follow(i) {
    if (!active(i)) return;
    if (residualLead !== i) capture(i);
    const p = panes[i];
    const moved = Math.abs(p.scrollTop - lastTop);
    lastTop = p.scrollTop;
    if (moved > 0) {
      const k = Math.exp(-moved / Math.max(1, p.clientHeight));
      residual = residual.map((r) => (Math.abs(r * k) < 0.5 ? 0 : r * k));
    }
    const { off, refs } = computed(i);
    refs.forEach((r, j) => {
      if (j === i || r === null) return;
      const q = panes[j];
      const top = scrollTopFor(r + residual[j], off, q.clientHeight, q.scrollHeight);
      if (Math.abs(q.scrollTop - top) >= 1) q.scrollTop = top;
    });
  }

  function measure() {
    maps = maps.map((_, k) => (active(k) && active(k + 1)
      ? buildMap(getAnchors(k), panes[k].scrollHeight, panes[k + 1].scrollHeight)
      : IDENTITY));
  }

  function animateTo(tops, animate, done) {
    stopAnimation();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce) {
      tops.forEach((top, j) => { if (top !== null) panes[j].scrollTop = top; });
      done();
      return;
    }
    const from = panes.map((p) => p.scrollTop);
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ANIMATION_MS);
      const e = 1 - (1 - t) ** 3;
      tops.forEach((top, j) => { if (top !== null) panes[j].scrollTop = from[j] + (top - from[j]) * e; });
      if (t < 1) anim.frame = requestAnimationFrame(step);
      else { anim = null; done(); }
    };
    anim = { frame: requestAnimationFrame(step), done };
  }

  function stopAnimation() {
    if (!anim) return;
    cancelAnimationFrame(anim.frame);
    const { done } = anim;
    anim = null;
    done();
  }

  /** Re-measure after layout changes (render, resize, font load). */
  function refresh() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      measure();
      if (enabled && !anim) follow(lead);
    });
  }

  const ro = new ResizeObserver(refresh);
  for (const p of panes) ro.observe(p);

  return {
    refresh,
    observe(el) { ro.observe(el); },
    setEnabled(on) { enabled = on; if (on) { residualLead = -1; refresh(); } },
    get enabled() { return enabled; },
    get lead() { return lead; },

    /** Forget hand-made offsets (after a new comparison). */
    reset() {
      stopAnimation();
      residual = panes.map(() => 0);
      residualLead = -1;
    },

    /**
     * Slides the panes so that content offset y in pane i and targets[j] in
     * each other pane line up at the same height. A null target is worked out
     * from the anchor maps. The aligned height becomes the new reading line.
     */
    align(i, y, targets, { animate = true } = {}) {
      stopAnimation();
      cancelAnimationFrame(frame);
      measure();
      const refs = refsFrom(i, y);
      const idx = panes.map((_, j) => j).filter((j) => refs[j] !== null);
      const ys = idx.map((j) => (j === i ? y : targets[j] ?? refs[j]));
      const preferred = y - panes[i].scrollTop;
      const { offset, tops } = alignPanes(ys, idx.map(maxTop), preferred, idx.indexOf(i));
      fraction = Math.min(1, Math.max(0, offset / Math.max(1, panes[i].clientHeight)));
      lead = i;
      const all = panes.map(() => null);
      idx.forEach((j, k) => { all[j] = tops[k]; });
      animateTo(all, animate, () => capture(i));
    },
  };
}

/** Top/bottom of an inline element relative to its scroll container's content. */
export function contentBox(el, container, containerRect = container.getBoundingClientRect()) {
  if (!el) return null;
  const rects = el.getClientRects();
  if (rects.length === 0) return null;
  const top = rects[0].top - containerRect.top + container.scrollTop;
  const bottom = rects[rects.length - 1].bottom - containerRect.top + container.scrollTop;
  return { top, bottom };
}
