import { useEffect, useMemo } from 'react';
import { avatarCatalog } from '../../../../packages/domain/src/avatars';
import type { Agent } from '../Catalog';
import { deskOrder } from './layout';

const names = {
  beanie: 'Ember', cat: 'Jinx', bloom: 'Bloom', snap: 'Snap', onyx: 'Onyx', orbit: 'Orbit', dusk: 'Dusk',
};
const colors = ['Orange', 'Gold', 'Blue', 'Mint', 'Violet', 'Rose'];
// First entry is the desk accent for the original look. Keep Ember and Jinx's existing outfit IDs.
const jackets = {
  beanie: [0, 1, 2, 3, 4, 5], cat: [1, 2, 3, 4, 5, 0], bloom: [5, 1, 2, 3, 4, 5],
  snap: [5, 0, 2, 3, 4, 5], onyx: [0, 0, 2, 3, 4, 5], orbit: [1, 0, 2, 3, 4, 5], dusk: [4, 1, 2, 3, 4, 5],
};
export const avatars = avatarCatalog.map((avatar, slot) => {
  const jacket = jackets[avatar.style][avatar.set];
  return { ...avatar, slot, name: names[avatar.style], jacket, color: avatar.set ? colors[jacket] : 'Original' };
});
export const characters = avatars.filter(avatar => !avatar.set);
export const findAvatar = (id?: string) => avatars.find(avatar => avatar.id === id);

function leastUsed(uses: number[]) {
  const min = Math.min(...uses);
  return uses.indexOf(min);
}

export function nextAvatar(assigned: Map<string, number>) {
  const uses = avatars.map(() => 0);
  for (const slot of assigned.values()) uses[slot]++;
  return leastUsed(uses);
}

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
    const slot = leastUsed(uses);
    assigned.set(key, slot);
    uses[slot]++;
  }
  return assigned;
}

// Older browsers stored six rows of eight slots followed by five single outfits.
function storedAvatar(value: string | number) {
  if (typeof value === 'string') return findAvatar(value);
  if (!Number.isInteger(value) || value < 0) return;
  if (value >= 48) return characters[2 + value - 48];
  if (value % 8 < 2) return avatars[Math.floor(value / 8) * characters.length + value % 8];
}

/** Saved choices take precedence over the browser's automatic assignments in both views. */
export function useWardrobe(organization: string, agents: Agent[]) {
  const storage = `zorg.office.avatars.${organization}`;
  const assigned = useMemo(() => {
    const previous = new Map<string, number>();
    try {
      for (const [key, value] of JSON.parse(localStorage.getItem(storage) ?? '[]')) {
        const avatar = storedAvatar(value);
        if (avatar) previous.set(key, avatar.slot);
      }
    } catch { /* Optional storage. */ }
    for (const agent of agents) {
      const selected = findAvatar(agent.avatar);
      if (selected) previous.set(agent.key, selected.slot);
    }
    return assignAvatars(deskOrder(agents).map(agent => agent.key), previous);
  }, [storage, agents]);
  useEffect(() => {
    try { localStorage.setItem(storage, JSON.stringify([...assigned].map(([key, slot]) => [key, avatars[slot].id]))); } catch { /* Private browsing. */ }
  }, [assigned, storage]);
  return assigned;
}
