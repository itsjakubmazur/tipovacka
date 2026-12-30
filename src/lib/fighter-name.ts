/** "Karlos Vémola" -> first "Karlos", last "Vémola". Everything after the first
 * word belongs to the surname ("Leandro Da Silva"), and a one-word name is all
 * surname - that is the part set big. */
export function splitName(name: string): { first: string; last: string } {
  const words = name.trim().split(/\s+/);
  return words.length < 2 ? { first: "", last: name.trim() } : { first: words[0], last: words.slice(1).join(" ") };
}
