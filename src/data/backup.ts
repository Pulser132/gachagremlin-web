/**
 * Whole-app backup / restore over a single JSON file.
 *
 * This is the manual guard against a cleared browser cache, and it defines the
 * exact payload shape a future Google Drive sync — and the Discord reminder
 * bot — will read. The schema is structured (not a raw localStorage key dump)
 * and versioned so those consumers have a stable contract:
 *
 *   { schemaVersion, app, exportedAt,
 *     games: { <game>: { activeUid, accounts: { <uid>: WishAccount }, reminders: string[],
 *                        eventPrefs?: { hiddenNames, hiddenCategories, hiddenBanners? },
 *                        endgame?: { <uid>: { roster?, marks?, plans? } } } },   // hsr only
 *     prefs: { selectedGame?, selectedRegion?, selectedView?, eventSort? } }
 *
 * Restore MERGES rather than overwrites (unioning pulls via the same dedupe as
 * import), so pulling in an older backup can never drop pulls made since. For
 * the Endgame data, the newer import or clear of a Roster wins whole, the latest mark or
 * unmark wins for each character, and the latest edit wins for a whole Plan.
 * Shared rosters belong to no account and are never included.
 * The re-fetchable wiki events cache (`gachagremlin:events:*`) is excluded.
 */
import type { GameKey, WishAccount } from '../types.ts';
import { isEventCategory } from './eventCategories.ts';
import {
  listHiddenBanners,
  listHiddenCategories,
  listHiddenNames,
  setHiddenBanners,
  setHiddenCategories,
  setHiddenNames,
} from './eventPrefs.ts';
import type { Plan } from './endgame/plan.ts';
import { loadPlans, restorePlans } from './endgame/planStore.ts';
import { loadMarks, loadStoredRoster, restoreMarks, restoreRoster, type HandMarks, type Roster } from './endgame/rosterStore.ts';
import { GAME_KEYS } from './wiki/games.ts';
import { listReminders, setReminders } from './reminders.ts';
import { getActiveUid, listAccounts, loadAccount, restoreAccount, setActiveUid } from './wishes/store.ts';

export const BACKUP_SCHEMA_VERSION = 2;
/** Version 2 added `games.hsr.endgame`; a version 1 file simply lacks it. */
const READABLE_VERSIONS: unknown[] = [1, BACKUP_SCHEMA_VERSION];
const BACKUP_APP = 'gachagremlin';

/** One Star Rail account's Endgame data. */
interface EndgameBackup {
  roster?: Roster;
  marks?: HandMarks;
  /** By Challenge period number. */
  plans?: Record<number, Plan>;
}

interface GameBackup {
  activeUid: string | null;
  accounts: Record<string, WishAccount>;
  reminders: string[];
  /** Optional (added post-v1-launch): hide rules + hidden sections for the
   * Events tab. Older files simply lack the key; absence means empty. */
  eventPrefs?: { hiddenNames: string[]; hiddenCategories: string[]; hiddenBanners?: string[] };
  /** Star Rail only, by UID. Added in version 2. */
  endgame?: Record<string, EndgameBackup>;
}

export interface BackupFile {
  schemaVersion: number;
  app: 'gachagremlin';
  exportedAt: number;
  games: Record<GameKey, GameBackup>;
  prefs: { selectedGame?: string; selectedRegion?: string; selectedView?: string; eventSort?: string };
}

const PREF_KEYS = {
  selectedGame: 'gachagremlin:selectedGame',
  selectedRegion: 'gachagremlin:selectedRegion',
  selectedView: 'gachagremlin:selectedView',
  eventSort: 'gachagremlin:eventSort',
} as const;

function readPref(key: string): string | undefined {
  try {
    return localStorage.getItem(key) ?? undefined;
  } catch {
    return undefined;
  }
}

function exportEndgame(uids: string[]): Record<string, EndgameBackup> {
  const endgame: Record<string, EndgameBackup> = {};
  for (const uid of uids) {
    const data: EndgameBackup = {};
    const roster = loadStoredRoster(uid);
    const marks = loadMarks(uid);
    const plans = loadPlans(uid);
    if (roster) data.roster = roster;
    if (Object.keys(marks).length) data.marks = marks;
    if (Object.keys(plans).length) data.plans = plans;
    if (Object.keys(data).length) endgame[uid] = data;
  }
  return endgame;
}

/** Collects every persisted account, active pointer, reminder, and pref into
 * one serializable object. */
export function exportAll(now: () => number = Date.now): BackupFile {
  const games = {} as Record<GameKey, GameBackup>;
  for (const game of GAME_KEYS) {
    const accounts: Record<string, WishAccount> = {};
    for (const { uid } of listAccounts(game)) {
      const account = loadAccount(game, uid);
      if (account) accounts[uid] = account;
    }
    games[game] = {
      activeUid: getActiveUid(game),
      accounts,
      reminders: listReminders(game),
      eventPrefs: {
        hiddenNames: listHiddenNames(game),
        hiddenCategories: listHiddenCategories(game),
        hiddenBanners: listHiddenBanners(game),
      },
    };
    if (game === 'hsr') games[game].endgame = exportEndgame(Object.keys(accounts));
  }

  const prefs: BackupFile['prefs'] = {};
  const selectedGame = readPref(PREF_KEYS.selectedGame);
  const selectedRegion = readPref(PREF_KEYS.selectedRegion);
  const selectedView = readPref(PREF_KEYS.selectedView);
  const eventSort = readPref(PREF_KEYS.eventSort);
  if (selectedGame) prefs.selectedGame = selectedGame;
  if (selectedRegion) prefs.selectedRegion = selectedRegion;
  if (selectedView) prefs.selectedView = selectedView;
  if (eventSort) prefs.eventSort = eventSort;

  return { schemaVersion: BACKUP_SCHEMA_VERSION, app: BACKUP_APP, exportedAt: now(), games, prefs };
}

function isGameKey(key: string): key is GameKey {
  return (GAME_KEYS as string[]).includes(key);
}

export interface RestoreResult {
  accounts: number;
  reminders: number;
}

/**
 * Thrown when a backup's `schemaVersion` isn't the one this build understands.
 *
 * Typed (rather than a bare Error) because cloud sync must branch on it: a file
 * written by a NEWER build must abort the sync outright rather than let this
 * build push its own older-shaped payload over it. String-matching an error
 * message for a data-loss guard would be far too brittle.
 */
export class UnsupportedBackupVersionError extends Error {
  readonly found: unknown;
  readonly expected: number;
  constructor(found: unknown, expected: number) {
    super(`Unsupported backup version ${String(found)}; expected ${expected}.`);
    this.name = 'UnsupportedBackupVersionError';
    this.found = found;
    this.expected = expected;
  }
}

/**
 * How a restore treats "view state" — the UI prefs and each game's activeUid.
 *
 * - `overwrite` (default): the file wins. What a manual "Import backup" has
 *   always done, and what someone deliberately restoring a file expects.
 * - `fill-if-absent`: only populate what isn't set locally. Used by cloud
 *   sync, which runs unattended and repeatedly: overwriting there would let a
 *   stale cloud copy silently revert the region/view you just picked on this
 *   device. Filling absent values still matters — a browser whose cache was
 *   cleared has no activeUid, and without one the Wishes tab renders empty
 *   even though the accounts just came back.
 */
export type ViewStateMode = 'overwrite' | 'fill-if-absent';

export interface ImportBackupOptions {
  viewState?: ViewStateMode;
}

function restoreEndgame(endgame: unknown): void {
  if (!endgame || typeof endgame !== 'object') return;
  for (const [uid, data] of Object.entries(endgame as Record<string, EndgameBackup | null>)) {
    if (!data || typeof data !== 'object') continue;
    // Its account may have been left out of the file. Not made active here.
    if (!loadAccount('hsr', uid)) restoreAccount('hsr', { uid, region: '', items: [], updatedAt: 0 });
    const stored = [restoreRoster(uid, data.roster), restoreMarks(uid, data.marks), restorePlans(uid, data.plans)];
    if (stored.includes(false)) throw new Error("This browser couldn't store the restored Endgame data.");
  }
}

/**
 * Merges a backup file back into local storage. Throws on a shape it doesn't
 * recognize, or if the browser can't store the Endgame data (so that a sync
 * stops before pushing without it). Returns how many accounts
 * and reminder subscriptions were brought in.
 */
export function importBackup(data: unknown, options: ImportBackupOptions = {}): RestoreResult {
  const viewState: ViewStateMode = options.viewState ?? 'overwrite';
  if (!data || typeof data !== 'object') throw new Error('Not a valid backup file.');
  const file = data as Partial<BackupFile>;
  if (file.app !== BACKUP_APP) throw new Error('This file is not a GachaGremlin backup.');
  if (!READABLE_VERSIONS.includes(file.schemaVersion)) {
    throw new UnsupportedBackupVersionError(file.schemaVersion, BACKUP_SCHEMA_VERSION);
  }
  if (!file.games || typeof file.games !== 'object') throw new Error('Backup file has no game data.');

  let accountCount = 0;
  let reminderCount = 0;

  for (const [game, backup] of Object.entries(file.games)) {
    if (!isGameKey(game) || !backup || typeof backup !== 'object') continue;
    const gameBackup = backup as Partial<GameBackup>;

    for (const account of Object.values(gameBackup.accounts ?? {})) {
      if (account && typeof account.uid === 'string' && Array.isArray(account.items)) {
        restoreAccount(game, account);
        accountCount++;
      }
    }

    if (game === 'hsr') restoreEndgame(gameBackup.endgame);

    // Union reminders so a restore adds subscriptions without dropping any
    // made locally since the backup.
    const incoming = Array.isArray(gameBackup.reminders) ? gameBackup.reminders.filter((k) => typeof k === 'string') : [];
    if (incoming.length > 0) {
      reminderCount += incoming.length;
      setReminders(game, incoming);
    }

    // Union event hide prefs the same way — a restore adds rules, never
    // removes them (un-hiding syncs push-only for exactly this reason).
    // setHiddenNames re-canonicalizes and dedupes; categories are filtered to
    // known values so a newer build's category can't corrupt this one.
    const hidePrefs = gameBackup.eventPrefs;
    if (hidePrefs && typeof hidePrefs === 'object') {
      const names = Array.isArray(hidePrefs.hiddenNames)
        ? hidePrefs.hiddenNames.filter((n): n is string => typeof n === 'string')
        : [];
      if (names.length > 0) {
        setHiddenNames(game, [...listHiddenNames(game), ...names]);
      }
      const categories = Array.isArray(hidePrefs.hiddenCategories)
        ? hidePrefs.hiddenCategories.filter(isEventCategory)
        : [];
      if (categories.length > 0) {
        setHiddenCategories(game, [...listHiddenCategories(game), ...categories]);
      }
      const banners = Array.isArray(hidePrefs.hiddenBanners)
        ? hidePrefs.hiddenBanners.filter((n): n is string => typeof n === 'string')
        : [];
      if (banners.length > 0) {
        setHiddenBanners(game, [...listHiddenBanners(game), ...banners]);
      }
    }

    // Only adopt the backup's active pointer if that account now exists — and
    // in fill-if-absent mode, only when this device isn't already pointed
    // somewhere (don't yank the account the user is looking at).
    if (typeof gameBackup.activeUid === 'string' && loadAccount(game, gameBackup.activeUid)) {
      if (viewState === 'overwrite' || getActiveUid(game) === null) {
        setActiveUid(game, gameBackup.activeUid);
      }
    }
  }

  if (file.prefs && typeof file.prefs === 'object') {
    for (const [name, key] of Object.entries(PREF_KEYS)) {
      const value = (file.prefs as Record<string, unknown>)[name];
      if (typeof value !== 'string') continue;
      if (viewState === 'fill-if-absent' && readPref(key) !== undefined) continue;
      try {
        localStorage.setItem(key, value);
      } catch {
        // storage unavailable — prefs just won't persist
      }
    }
  }

  return { accounts: accountCount, reminders: reminderCount };
}
