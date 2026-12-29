/**
 * The imported Roster of each Star Rail UID, one per
 * `gachagremlin:roster:hsr:<uid>`, and its Hand marks, kept apart under
 * `gachagremlin:marks:hsr:<uid>`. The account itself (switcher entry and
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

/** By character key (`RosterEntry.key`). A mark taken back stays, unowned, so
 * that a merge doesn't bring it back. */
export type HandMarks = Partial<Record<string, { owned: boolean; at: number }>>;

const marksKey = (uid: string) => `gachagremlin:marks:hsr:${uid}`;

export function loadMarks(uid: string): HandMarks {
  try {
    const marks = JSON.parse(localStorage.getItem(marksKey(uid)) ?? 'null') as HandMarks | null;
    return marks && typeof marks === 'object' ? marks : {};
  } catch {
    return {}; // corrupt entry or storage unavailable
  }
}

function saveMarks(uid: string, marks: HandMarks): boolean {
  try {
    localStorage.setItem(marksKey(uid), JSON.stringify(marks));
    return true;
  } catch {
    return false;
  }
}

/** Marks or unmarks one character. False if the browser couldn't store it. */
export function setMark(uid: string, key: string, owned: boolean, now: () => number = Date.now): boolean {
  return saveMarks(uid, { ...loadMarks(uid), [key]: { owned, at: now() } });
}

/** Removes the import, and takes back every Hand mark. */
export function clearRoster(uid: string, now: () => number = Date.now): void {
  const marks = Object.entries(loadMarks(uid));
  if (marks.length) {
    const at = now();
    saveMarks(uid, Object.fromEntries(marks.map(([key, mark]) => [key, mark?.owned ? { owned: false, at } : mark])));
  }
  try {
    localStorage.removeItem(rosterKey(uid));
  } catch {
    // storage unavailable — nothing persisted to remove
  }
}

/** For a deleted account: nothing is kept, not even unmarks. */
export function deleteRoster(uid: string): void {
  try {
    localStorage.removeItem(rosterKey(uid));
    localStorage.removeItem(marksKey(uid));
  } catch {
    // storage unavailable — nothing persisted to remove
  }
}
