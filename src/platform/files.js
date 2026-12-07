// File access adapter. The web build uses a file input and drag-and-drop.
// For the Tauri port, replace these two functions with ones backed by
// @tauri-apps/plugin-dialog (open) and @tauri-apps/plugin-fs (readTextFile);
// nothing else in the app touches the filesystem.

export const ACCEPT = '.txt,.md,.markdown,.text,.rst,.org,.tex,text/plain,text/markdown';

/**
 * Ask the user to choose a text file.
 * @returns {Promise<{ name: string, text: string } | null>} null if cancelled.
 */
export function pickTextFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = ACCEPT;
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      resolve(file ? await readFile(file) : null);
    });
    input.addEventListener('cancel', () => resolve(null));
    input.click();
  });
}

/**
 * Read a File (from a drop or an input).
 * @param {File} file
 * @returns {Promise<{ name: string, text: string }>}
 */
export async function readFile(file) {
  return { name: file.name, text: await file.text() };
}
