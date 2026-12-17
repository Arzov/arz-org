const styles = ['beanie', 'cat', 'cap', 'fox', 'bear', 'pompom', 'panda', 'rabbit'] as const;

/** Each silhouette wears all six jacket colors before we reuse an outfit. */
export const avatars = Array.from({ length: 6 }, (_, set) =>
  styles.map((style, i) => ({ style, set, jacket: (i + set) % 6 }))).flat();

export function assignAvatars(keys: string[], previous = new Map<string, number>()) {
  const assigned = new Map<string, number>();
  const uses = avatars.map(() => 0);
  // Reserve returning agents' outfits before dressing new arrivals, irrespective of desk order.
  for (const key of keys) {
    const slot = previous.get(key);
    if (slot === undefined || !Number.isInteger(slot) || !avatars[slot]) continue;
    assigned.set(key, slot);
    uses[slot]++;
  }
  for (const key of keys) {
    if (assigned.has(key)) continue;
    const slot = uses.indexOf(Math.min(...uses));
    assigned.set(key, slot);
    uses[slot]++;
  }
  return assigned;
}

/** A per-browser display preference, scoped like the rest of the organization's UI. */
export function wardrobe(organization: string, keys: string[]) {
  const storage = `zorg.office.avatars.${organization}`;
  let previous = new Map<string, number>();
  try { previous = new Map(JSON.parse(localStorage.getItem(storage) ?? '[]')); } catch { /* Optional storage. */ }
  const assigned = assignAvatars(keys, previous);
  try { localStorage.setItem(storage, JSON.stringify([...assigned])); } catch { /* Private browsing. */ }
  return assigned;
}
