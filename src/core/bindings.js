// core/bindings: pure edits of key bindings for the key binding screen (ui/keys.js).
// Bindings map an action to a list of up to SLOTS_PER_ACTION codes; the list has no holes, so
// slot i is list[i]. Every function returns a new object and leaves its input alone.

export const SLOTS_PER_ACTION = 2;

function copy(bindings) {
  const out = {};
  for (const a of Object.keys(bindings)) out[a] = [...bindings[a]];
  return out;
}

/**
 * Put `code` in slot `slot` of `action` (code null clears the slot).
 * - The other slot of the action stays as it is; nothing is reordered.
 * - A code that another action had is removed there, and only there.
 * - A code this action already has stays where it is: pressing it again changes nothing.
 * - A slot past the end of the list appends (an empty first slot is not kept as a hole).
 */
export function assignBinding(bindings, action, slot, code) {
  const out = copy(bindings);
  const list = out[action] || (out[action] = []);
  if (!code) {
    if (slot < list.length) list.splice(slot, 1);
    return out;
  }
  if (list.includes(code)) return out;
  for (const a of Object.keys(out)) if (a !== action) out[a] = out[a].filter((c) => c !== code);
  if (slot < list.length) list[slot] = code;
  else if (list.length < SLOTS_PER_ACTION) list.push(code);
  return out;
}

/** The key code of the digit key of weapon slot i (from 0): Digit1 to Digit9, then Digit0 for the tenth. */
export function slotDigit(i) { return 'Digit' + ((i + 1) % 10); }

/**
 * The first key of each of the `count` weapon slot actions (slot1, slot2, ...), those that have one, and whether
 * they are the plain row of digit keys 1 2 3 ... 9 0 (the controls screen then reads 1-0 instead of a list; no keys
 * at all are no row).
 */
export function slotRange(bindings, count) {
  const codes = [];
  for (let i = 0; i < count; i++) {
    const c = (bindings['slot' + (i + 1)] || [])[0];
    if (c) codes.push(c);
  }
  return { codes, digits: codes.length > 0 && codes.every((c, i) => c === slotDigit(i)) };
}
