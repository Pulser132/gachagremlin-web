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
  /** A cleared Roster, stored empty with the time of the clear so that a merge
   * doesn't bring the older import back. */
  cleared?: true;
}

const rosterKey = (uid: string) => `gachagremlin:roster:hsr:${uid}`;

export function loadRoster(uid: string): Roster | null {
  const roster = loadStoredRoster(uid);
  return roster?.cleared ? null : roster;
}

/** A cleared Roster included, for backing up and merging. */
export function loadStoredRoster(uid: string): Roster | null {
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
  return writeRoster(uid, { importedAt: now(), characters });
}

function writeRoster(uid: string, roster: Roster): boolean {
  try {
    localStorage.setItem(rosterKey(uid), JSON.stringify(roster));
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

/** Merges a backed-up Roster: the newer import wins whole. False if the
 * browser couldn't store it. */
export function restoreRoster(uid: string, incoming: unknown): boolean {
  const roster = incoming as Partial<Roster> | null | undefined;
  if (!roster || !Number.isFinite(roster.importedAt) || !Array.isArray(roster.characters)) return true;
  const local = loadStoredRoster(uid);
  if (local && local.importedAt >= roster.importedAt!) return true;
  const characters = roster.characters.filter((c) => Number.isFinite(c?.id) && typeof c.name === 'string');
  return writeRoster(uid, { importedAt: roster.importedAt!, characters, ...(roster.cleared && { cleared: true }) });
}

/** Merges backed-up Hand marks: for each character the latest mark or unmark
 * wins. False if the browser couldn't store them. */
export function restoreMarks(uid: string, incoming: unknown): boolean {
  if (!incoming || typeof incoming !== 'object') return true;
  const marks = loadMarks(uid);
  let changed = false;
  for (const [key, mark] of Object.entries(incoming as HandMarks)) {
    if (typeof mark?.owned !== 'boolean' || !Number.isFinite(mark.at)) continue;
    const local = marks[key];
    if (local && local.at >= mark.at) continue;
    marks[key] = { owned: mark.owned, at: mark.at };
    changed = true;
  }
  return !changed || saveMarks(uid, marks);
}

/** Removes the import, and takes back every Hand mark. */
export function clearRoster(uid: string, now: () => number = Date.now): void {
  const marks = Object.entries(loadMarks(uid));
  const at = now();
  if (marks.length) {
    saveMarks(uid, Object.fromEntries(marks.map(([key, mark]) => [key, mark?.owned ? { owned: false, at } : mark])));
  }
  writeRoster(uid, { importedAt: at, characters: [], cleared: true });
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
