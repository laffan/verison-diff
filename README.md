# Version Diff

A side-by-side diff for prose. Instead of flagging whole lines, it works sentence by sentence: each sentence on the left (original) and right (revised) is marked as unchanged, **edited** (orange, with the changed words picked out), **removed** (red) or **added** (green). Hovering a sentence highlights its counterpart on the other side, and the panes scroll together, anchored on matching sentences.

It is a static site with no build step and no dependencies.

## Use

- Press **Edit** to paste text into either side, then **Compare** (or Ctrl/Cmd+Enter).
- **Open…** or drop a file on a pane to load `.txt`, `.md` and similar plain-text files.
- **Swap** exchanges the two sides; **Sync scroll** turns linked scrolling on or off.
- **Click a sentence** to slide the other columns so its counterpart starts at the same height. The height you clicked at becomes the line that scrolling keeps aligned.
- **Click a count** in the top bar (edited, added, removed, moved) to show only that kind of sentence, with a dashed divider wherever other text was left out. Click any sentence to bring the full text back with that sentence where it was on screen, or click the count again.
- **Draft** opens a third column with an editable copy of the revised text. Type in it directly (no need for Edit mode); **Copy** puts it on the clipboard and **Reset** replaces it with the revised text again. It scrolls with the other columns and hovering links its sentences to theirs, without change highlighting. A draft you have not edited follows the revised text when that changes; an edited one is kept.
- Your documents and the draft are kept in the browser's local storage between visits.

## Run locally

ES modules need to be served over HTTP, so open it through any static server:

```sh
npm start            # npx http-server on http://localhost:8080
# or
python3 -m http.server 8080
```

Run the engine tests (Node 20+):

```sh
npm test
```

## How the comparison works

1. **Segmentation** (`src/engine/segment.js`). Text is split into paragraphs on blank lines, then into sentences with rules that handle common abbreviations (Dr., e.g., Fig.), initials, decimals, ellipses, quotes and brackets after the full stop, and Markdown list items and headings. Single newlines inside a paragraph are treated as soft wraps. It is rule-based rather than `Intl.Segmenter` so the same text splits the same way in every browser and webview.
2. **Exact matches first** (`src/engine/align.js`). Sentences that are identical apart from whitespace are aligned with a longest-common-subsequence pass (Myers' algorithm). These become fixed anchors.
3. **Edits between anchors.** For each stretch between anchors, a small dynamic program pairs leftover sentences in order, maximising the number of shared words. A pair counts as an edit when its similarity (shared-word LCS ratio, with a character-bigram fallback for very short sentences) is at least 0.4. It can also pair one sentence with two, so a split or merged sentence shows as one edit rather than an edit plus an addition. Anything unpaired is removed or added.
4. **Moves.** A removed sentence that reappears verbatim elsewhere is linked to its new position (shown with a dashed underline; hover shows both ends).
5. **Word diff** (`src/engine/worddiff.js`). Edited pairs get a word-level LCS diff.

Synced scrolling (`src/ui/scroll-map.js`, `src/ui/scroll-sync.js`) builds a piecewise-linear map from the top and bottom of every aligned sentence pair, and keeps one reading line aligned across the panes: by default a third of the way down the viewport, or wherever you last clicked a sentence. Every pane uses the same line, so matching sentences sit side by side. In the first and last viewport of scrolling the line eases to the very top and bottom, so every pane can reach its first and last lines. The columns form a chain (original ↔ revised ↔ draft); the draft is linked to the revised text by running the same sentence alignment between them. When panes are moved by hand, the difference is kept and fades out as you scroll, so nothing jumps.

### Known limits

- Edited sentences that also moved far away show as removed and added (only exact moves are linked).
- Very large rewrites with no matching sentences at all (over about 4 million sentence pairs in one stretch) skip edit detection and show as removed and added.
- Abbreviation handling is tuned for English.
- Plain text only; Markdown is shown as written, not rendered.

## Project layout

```
index.html, styles.css
src/engine/    pure diff engine, no DOM (segment, lcs, align, worddiff)
src/ui/        rendering, cross-column links, synced scrolling, draft column
src/platform/  file and storage adapters (the only browser-specific I/O)
test/          node:test suites for the engine, scroll math and column links
```

## Deploying

There is no build step, so GitHub Pages can serve the repository as it is: **Settings → Pages → Build and deployment → Deploy from a branch**, branch `main`, folder `/ (root)`. The empty `.nojekyll` file tells Pages to skip Jekyll and serve the files untouched.

## Porting to Tauri

The engine is DOM-free and the UI only touches files through `src/platform/files.js` and `src/platform/storage.js`. A Tauri build can serve this folder as its frontend (`frontendDist`) and replace those two modules with versions backed by `@tauri-apps/plugin-dialog` and `@tauri-apps/plugin-fs`.
