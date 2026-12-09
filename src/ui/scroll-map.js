// Pure math for synced scrolling (no DOM, so it is unit-tested).
//
// Each aligned sentence pair gives two anchor points (top of both, bottom of
// both) in content coordinates. Between anchors we interpolate linearly, so
// a long added passage on one side makes the other side slow down instead of
// drifting out of step.

/**
 * Builds a monotonic piecewise-linear map from left offsets to right offsets.
 * @param {Array<[number, number]>} points [leftY, rightY] pairs, any order
 * @param {number} leftHeight total scrollable content height of the left pane
 * @param {number} rightHeight same for the right pane
 */
export function buildMap(points, leftHeight, rightHeight) {
  const sorted = [...points].sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const xs = [0];
  const ys = [0];
  for (const [x, y] of sorted) {
    if (x > xs[xs.length - 1] && y > ys[ys.length - 1] && x < leftHeight && y < rightHeight) {
      xs.push(x);
      ys.push(y);
    }
  }
  xs.push(Math.max(leftHeight, xs[xs.length - 1] + 1));
  ys.push(Math.max(rightHeight, ys[ys.length - 1] + 1));
  return { xs, ys };
}

/** Interpolates v through (from -> to). Both arrays strictly increasing. */
export function interpolate(v, from, to) {
  if (v <= from[0]) return to[0];
  const last = from.length - 1;
  if (v >= from[last]) return to[last];
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (from[mid] <= v) lo = mid; else hi = mid;
  }
  const t = (v - from[lo]) / (from[hi] - from[lo]);
  return to[lo] + t * (to[hi] - to[lo]);
}

/**
 * Distance from the top of the viewport to the reading line: the line that is
 * kept aligned across panes. Every pane uses the same line, so matching
 * sentences sit at the same height on screen.
 *
 * The line normally sits at `fraction` of the viewport. In the first and last
 * stretch of scrolling it eases to the very top and very bottom, so that at
 * either end of the leading pane the other panes reach their ends too.
 *
 * @param {number} scrollTop
 * @param {number} viewport
 * @param {number} content
 * @param {number} fraction 0..1
 */
export function referenceOffset(scrollTop, viewport, content, fraction) {
  const max = content - viewport;
  if (max <= 0) return 0;
  const s = Math.min(max, Math.max(0, scrollTop));
  // Short documents: slide the line through the viewport as you scroll.
  if (max < viewport) return viewport * (s / max);
  const atMost = s; // at the top, the line is at the top
  const atLeast = viewport - (max - s); // at the bottom, at the bottom
  return Math.min(atMost, Math.max(atLeast, fraction * viewport));
}

/**
 * Where to put a pane so that content offset `ref` sits `offset` below the top
 * of its viewport, within what the pane can scroll to.
 */
export function scrollTopFor(ref, offset, viewport, content) {
  const max = Math.max(0, content - viewport);
  return Math.min(max, Math.max(0, ref - offset));
}

/**
 * Click-to-align: chooses one viewport offset at which every pane can show its
 * target line, staying as close as possible to `preferred` (where the clicked
 * line already is). Returns the offset and each pane's scrollTop.
 *
 * @param {number[]} targets content offset to align in each pane
 * @param {number[]} maxes each pane's maximum scrollTop
 * @param {number} preferred current viewport offset of the clicked line
 * @param {number} clicked index of the clicked pane (kept reachable first)
 */
export function alignPanes(targets, maxes, preferred, clicked) {
  let lo = -Infinity;
  let hi = Infinity;
  targets.forEach((y, i) => {
    lo = Math.max(lo, y - maxes[i]);
    hi = Math.min(hi, y);
  });
  if (lo > hi) {
    // No single line works for every pane: favour the clicked one.
    lo = targets[clicked] - maxes[clicked];
    hi = targets[clicked];
  }
  const offset = Math.min(hi, Math.max(lo, preferred));
  const tops = targets.map((y, i) => Math.min(maxes[i], Math.max(0, y - offset)));
  return { offset, tops };
}
