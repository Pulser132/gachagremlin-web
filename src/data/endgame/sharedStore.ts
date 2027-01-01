/**
 * The Shared rosters kept on this device, together under
 * `gachagremlin:shared:hsr`. They belong to no account, so neither the backup
 * nor Drive sync reads them. Each one's Plans are kept by `planStore.ts` under
 * `sharedOwner(id)`, which no UID can collide with.
 */
import { deletePlans } from './planStore.ts';
import type { RosterCharacter } from './rosterImport.ts';

export interface SharedRoster {
  id: string;
  /** Unique among them, whatever the case. */
  name: string;
  characters: RosterCharacter[];
}

const KEY = 'gachagremlin:shared:hsr';

export const sharedOwner = (id: string) => `shared:${id}`;

export function loadShared(): SharedRoster[] {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '[]') as SharedRoster[];
    return Array.isArray(stored) ? stored.filter((s) => s?.id && s.name && Array.isArray(s.characters)) : [];
  } catch {
    return []; // corrupt entry or storage unavailable
  }
}

function write(rosters: SharedRoster[]): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(rosters));
    return true;
  } catch {
    return false;
  }
}

export function findShared(name: string): SharedRoster | undefined {
  const wanted = name.trim().toLowerCase();
  return loadShared().find((s) => s.name.toLowerCase() === wanted);
}

/** Adds a Shared roster, or replaces the one of that name, which keeps its
 * Plans. Returns its id; null if the browser couldn't store it. */
export function saveShared(name: string, characters: RosterCharacter[]): string | null {
  const id = findShared(name)?.id ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const saved = { id, name: name.trim(), characters };
  const rosters = loadShared();
  const at = rosters.findIndex((s) => s.id === id);
  if (at < 0) rosters.push(saved);
  else rosters[at] = saved;
  return write(rosters) ? id : null;
}

/** False if another has the name, or the browser couldn't store it. */
export function renameShared(id: string, name: string): boolean {
  const taken = findShared(name);
  if (taken && taken.id !== id) return false;
  return write(loadShared().map((s) => (s.id === id ? { ...s, name: name.trim() } : s)));
}

/** With its Plans. False if the browser couldn't store the removal. */
export function removeShared(id: string): boolean {
  if (!write(loadShared().filter((s) => s.id !== id))) return false;
  deletePlans(sharedOwner(id));
  return true;
}
