/**
 * The imported Roster of each Star Rail UID, one per
 * `gachagremlin:roster:hsr:<uid>`. The account itself (switcher entry and
 * nickname) is the one pull history uses, in `../wishes/store.ts`.
 */
import { ensureAccount } from '../wishes/store.ts';
import type { RosterCharacter } from './rosterImport.ts';

export interface Roster {
  importedAt: number;
  characters: RosterCharacter[];
}

const rosterKey = (uid: string) => `gachagremlin:roster:hsr:${uid}`;

export function loadRoster(uid: string): Roster | null {
  try {
    const roster = JSON.parse(localStorage.getItem(rosterKey(uid)) ?? 'null') as Roster | null;
    return roster && Array.isArray(roster.characters) ? roster : null;
  } catch {
    return null; // corrupt entry or storage unavailable
  }
}

/** Replaces the UID's Roster, giving it an account and making it the one shown.
 * False if the browser couldn't store it. */
export function saveRoster(uid: string, characters: RosterCharacter[], now: () => number = Date.now): boolean {
  ensureAccount('hsr', uid);
  try {
    localStorage.setItem(rosterKey(uid), JSON.stringify({ importedAt: now(), characters } satisfies Roster));
    return true;
  } catch {
    return false;
  }
}

export function clearRoster(uid: string): void {
  try {
    localStorage.removeItem(rosterKey(uid));
  } catch {
    // storage unavailable — nothing persisted to remove
  }
}
