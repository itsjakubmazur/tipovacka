/** Advance widths of Anton's capitals in em, measured from the font itself.
 * Accents do not change them. */
const WIDTHS: Record<string, number> = {
  A: 0.485, B: 0.479, C: 0.474, D: 0.493, E: 0.412, F: 0.399, G: 0.485, H: 0.499, I: 0.227,
  J: 0.466, K: 0.472, L: 0.397, M: 0.746, N: 0.498, O: 0.486, P: 0.472, Q: 0.494, R: 0.477,
  S: 0.461, T: 0.396, U: 0.474, V: 0.469, W: 0.712, X: 0.484, Y: 0.446, Z: 0.41,
  "Ł": 0.417, " ": 0.234, "-": 0.311, "'": 0.214, ".": 0.229,
};
const TRACKING = 0.005;

/** How wide a name set in `.display-type` comes out, in em - so it can be sized
 * to fill a line exactly without measuring anything in the browser. */
export function displayWidth(text: string): number {
  const letters = [...text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toUpperCase()];
  return letters.reduce((sum, letter) => sum + (WIDTHS[letter] ?? 0.49) + TRACKING, 0);
}
