// Persists the two documents between visits. Swap for a Tauri store or a
// file-backed implementation later; the app only calls load() and save().

const KEY = 'version-diff:v1';

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or unavailable (private mode): not fatal.
  }
}
