import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKUP_SCHEMA_VERSION, exportAll, importBackup, UnsupportedBackupVersionError } from '../src/data/backup.ts';
import { hideBanner, hideEvent, listHiddenBanners, listHiddenCategories, listHiddenNames, setCategoryHidden, unhideEvent } from '../src/data/eventPrefs.ts';
import { emptyPlan, type Plan } from '../src/data/endgame/plan.ts';
import { loadPlan, savePlan } from '../src/data/endgame/planStore.ts';
import type { RosterCharacter } from '../src/data/endgame/rosterImport.ts';
import { clearRoster, loadMarks, loadRoster, saveRoster, setMark } from '../src/data/endgame/rosterStore.ts';
import { listReminders, toggleReminder } from '../src/data/reminders.ts';
import { getActiveUid, importPayload, listAccounts, loadAccount, setActiveUid, setNickname } from '../src/data/wishes/store.ts';
import type { WishItem, WishPayload } from '../src/types.ts';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear(): void {
    this.map.clear();
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

function item(id: string, overrides: Partial<WishItem> = {}): WishItem {
  return { id, bannerType: '301', name: 'Test', itemType: 'Character', rank: '4', time: '2026-01-01 00:00:00', ...overrides };
}

function makePayload(overrides: Partial<WishPayload> = {}): WishPayload {
  return { game: 'genshin', uid: 'uid1', region: 'os_usa', exportedAt: 1000, items: [item('1'), item('2')], ...overrides };
}

beforeEach(() => {
  vi.stubGlobal('localStorage', new MemoryStorage());
});

/** Populates two genshin accounts, an hsr account, a nickname, a reminder,
 * and a pref — a representative slice of app state. */
function seed(): void {
  importPayload(makePayload({ uid: 'main', items: [item('1'), item('2')] }));
  importPayload(makePayload({ uid: 'alt', items: [item('3')] }));
  importPayload(makePayload({ game: 'hsr', uid: 'hsr1', items: [item('9')] }));
  setNickname('genshin', 'main', 'Main');
  toggleReminder('genshin', 'genshin:character event wish:test banner');
  localStorage.setItem('gachagremlin:selectedGame', 'hsr');
}

describe('exportAll', () => {
  it('captures accounts, active uid, nickname, reminders, and prefs', () => {
    seed();
    const backup = exportAll(() => 42);

    expect(backup.schemaVersion).toBe(BACKUP_SCHEMA_VERSION);
    expect(backup.app).toBe('gachagremlin');
    expect(backup.exportedAt).toBe(42);
    expect(Object.keys(backup.games.genshin.accounts).sort()).toEqual(['alt', 'main']);
    expect(backup.games.genshin.accounts.main.nickname).toBe('Main');
    expect(backup.games.genshin.activeUid).toBe('alt'); // last imported for genshin
    expect(backup.games.genshin.reminders).toEqual(['genshin:character event wish:test banner']);
    expect(backup.prefs.selectedGame).toBe('hsr');
  });
});

describe('importBackup', () => {
  it('round-trips through a cleared cache', () => {
    seed();
    const backup = exportAll();

    localStorage.clear(); // simulate the user wiping browser storage

    const result = importBackup(backup);
    expect(result.accounts).toBe(3);
    expect(result.reminders).toBe(1);

    expect(loadAccount('genshin', 'main')?.items.map((i) => i.id)).toEqual(['1', '2']);
    expect(loadAccount('genshin', 'main')?.nickname).toBe('Main');
    expect(loadAccount('hsr', 'hsr1')?.items.map((i) => i.id)).toEqual(['9']);
    expect(getActiveUid('genshin')).toBe('alt');
    expect(listReminders('genshin')).toEqual(['genshin:character event wish:test banner']);
    expect(localStorage.getItem('gachagremlin:selectedGame')).toBe('hsr');
  });

  it('merges (never duplicates) when importing over existing data', () => {
    importPayload(makePayload({ uid: 'main', items: [item('1')] }));
    const backup = exportAll();
    // local gains a new pull after the backup was taken
    importPayload(makePayload({ uid: 'main', items: [item('5')] }));

    importBackup(backup);
    // union of {1} (backup) and {1,5} (local), no duplicate 1
    expect(loadAccount('genshin', 'main')?.items.map((i) => i.id)).toEqual(['1', '5']);
  });

  // fullImportedAt rides the v1 schema additively: exportAll serializes whole
  // WishAccount objects, so no version bump — and both directions must hold.
  it('round-trips fullImportedAt through export → clear → import', () => {
    importPayload(makePayload({ uid: 'main', fullImport: true }), () => 777);
    const backup = exportAll();
    localStorage.clear();
    importBackup(backup);
    expect(loadAccount('genshin', 'main')?.fullImportedAt).toBe(777);
  });

  it('imports a v1 backup written before fullImportedAt existed (field absent everywhere)', () => {
    importPayload(makePayload({ uid: 'main', fullImport: true }), () => 777);
    const backup = exportAll();
    // Strip the field, as a backup from an older build genuinely lacks it.
    delete backup.games.genshin.accounts.main.fullImportedAt;
    localStorage.clear();
    const result = importBackup(backup);
    expect(result.accounts).toBe(1);
    // Absent correctly reads as "this account still needs a full import".
    expect(loadAccount('genshin', 'main')?.fullImportedAt).toBeUndefined();
  });

  it('unions reminders rather than replacing them', () => {
    toggleReminder('genshin', 'a');
    const backup = exportAll();
    toggleReminder('genshin', 'a'); // removed locally
    toggleReminder('genshin', 'b'); // added locally

    importBackup(backup);
    expect(listReminders('genshin').sort()).toEqual(['a', 'b']);
  });

  it('exports live keys only and counts imports as fresh bells over tombstones', () => {
    toggleReminder('genshin', 'a');
    toggleReminder('genshin', 'a'); // tombstone
    toggleReminder('genshin', 'b');
    const backup = exportAll();
    expect(backup.games.genshin.reminders).toEqual(['b']);
    toggleReminder('genshin', 'b'); // tombstone b
    importBackup(backup);
    expect(listReminders('genshin')).toEqual(['b']);
  });

  it('rejects a non-GachaGremlin or wrong-version file', () => {
    expect(() => importBackup({ app: 'other', schemaVersion: 1, games: {} })).toThrow(/not a GachaGremlin backup/i);
    expect(() => importBackup({ app: 'gachagremlin', schemaVersion: 999, games: {} })).toThrow(/Unsupported backup version/i);
    expect(() => importBackup(null)).toThrow(/valid backup/i);
  });

  // Cloud sync must be able to tell "this file came from a newer build" apart
  // from every other rejection, because that case has to abort the sync rather
  // than push this build's older-shaped payload over the newer one.
  it('throws a typed UnsupportedBackupVersionError, distinguishable from other rejections', () => {
    expect(() => importBackup({ app: 'gachagremlin', schemaVersion: 3, games: {} })).toThrow(UnsupportedBackupVersionError);
    try {
      importBackup({ app: 'gachagremlin', schemaVersion: 3, games: {} });
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(UnsupportedBackupVersionError);
      expect((e as UnsupportedBackupVersionError).found).toBe(3);
      expect((e as UnsupportedBackupVersionError).expected).toBe(BACKUP_SCHEMA_VERSION);
    }
    // The other rejection paths must NOT masquerade as a version problem.
    expect(() => importBackup({ app: 'other', schemaVersion: 1, games: {} })).not.toThrow(UnsupportedBackupVersionError);
    expect(() => importBackup(null)).not.toThrow(UnsupportedBackupVersionError);
  });
});

describe('event prefs in backups', () => {
  it('exportAll captures hide rules, hidden categories, and the sort pref', () => {
    hideEvent('genshin', 'Heated Battle Mode: Automatic Chess');
    setCategoryHidden('genshin', 'web', true);
    localStorage.setItem('gachagremlin:eventSort', 'time');

    const backup = exportAll();
    expect(backup.games.genshin.eventPrefs).toEqual({
      hiddenNames: ['heated battle mode'],
      hiddenCategories: ['web'],
      hiddenBanners: [],
    });
    expect(backup.games.hsr.eventPrefs).toEqual({ hiddenNames: [], hiddenCategories: [], hiddenBanners: [] });
    expect(backup.prefs.eventSort).toBe('time');
  });

  it('imports by union, re-canonicalizing names and filtering categories', () => {
    hideEvent('genshin', 'Local Rule');
    setCategoryHidden('genshin', 'other', true);

    const backup = exportAll();
    backup.games.genshin.eventPrefs = {
      // Raw variants a foreign/legacy file might carry — must canonicalize.
      hiddenNames: ['Heated Battle Mode: Prevailing Winds', 'LOCAL rule', 42 as never],
      hiddenCategories: ['web', 'bogus' as never],
    };

    importBackup(backup);
    expect(listHiddenNames('genshin').sort()).toEqual(['heated battle mode', 'local rule']);
    expect(listHiddenCategories('genshin').sort()).toEqual(['other', 'web']);
  });

  it('never removes a local rule — un-hiding is push-only for exactly this reason', () => {
    const key = hideEvent('genshin', 'Heated Battle Mode');
    const backup = exportAll();
    unhideEvent('genshin', key); // player un-hides after the backup was taken

    importBackup(backup);
    // The union resurrects it — which is why the un-hide path must sync
    // push-only instead of merging (verified at the sync layer, not here).
    expect(listHiddenNames('genshin')).toEqual(['heated battle mode']);
  });

  it('exports banner rules and imports them by union, deduped and canonicalized', () => {
    hideBanner('genshin', 'Local Banner 2026-01-01');
    const backup = exportAll();
    expect(backup.games.genshin.eventPrefs?.hiddenBanners).toEqual(['local banner 2026-01-01']);
    expect(backup.schemaVersion).toBe(2);

    backup.games.genshin.eventPrefs!.hiddenBanners = ['LOCAL  banner 2026-01-01', 'Other 2026-02-02', 7 as never];
    importBackup(backup);
    expect(listHiddenBanners('genshin').sort()).toEqual(['local banner 2026-01-01', 'other 2026-02-02']);
    expect(listHiddenNames('genshin')).toEqual([]);
  });

  it('loads a backup whose eventPrefs lacks hiddenBanners as empty', () => {
    const backup = exportAll();
    delete backup.games.genshin.eventPrefs!.hiddenBanners;
    importBackup(backup);
    expect(listHiddenBanners('genshin')).toEqual([]);
  });

  it('imports a legacy v1 file without eventPrefs cleanly', () => {
    seed();
    const backup = exportAll();
    for (const game of Object.values(backup.games)) delete game.eventPrefs;
    localStorage.clear();

    const result = importBackup(backup);
    expect(result.accounts).toBe(3);
    expect(listHiddenNames('genshin')).toEqual([]);
    expect(listHiddenCategories('genshin')).toEqual([]);
  });

  it('eventSort follows viewState: fill-if-absent preserves local, overwrite replaces', () => {
    localStorage.setItem('gachagremlin:eventSort', 'time');
    const backup = exportAll();

    localStorage.setItem('gachagremlin:eventSort', 'name'); // picked on this device
    importBackup(backup, { viewState: 'fill-if-absent' });
    expect(localStorage.getItem('gachagremlin:eventSort')).toBe('name');

    importBackup(backup); // manual restore: overwrite
    expect(localStorage.getItem('gachagremlin:eventSort')).toBe('time');

    localStorage.removeItem('gachagremlin:eventSort');
    importBackup(backup, { viewState: 'fill-if-absent' });
    expect(localStorage.getItem('gachagremlin:eventSort')).toBe('time');
  });
});

describe('importBackup viewState', () => {
  it("defaults to overwrite, so a manual restore's prefs and activeUid still win", () => {
    seed();
    const backup = exportAll();

    // Diverge locally from what the backup holds.
    localStorage.setItem('gachagremlin:selectedGame', 'zzz');
    setActiveUid('genshin', 'main');

    importBackup(backup); // no options — must behave exactly as before
    expect(localStorage.getItem('gachagremlin:selectedGame')).toBe('hsr');
    expect(getActiveUid('genshin')).toBe('alt');
  });

  it('fill-if-absent leaves prefs and activeUid that are already set alone', () => {
    seed();
    const backup = exportAll();

    localStorage.setItem('gachagremlin:selectedGame', 'zzz');
    setActiveUid('genshin', 'main');

    importBackup(backup, { viewState: 'fill-if-absent' });
    // The device's own choices survive an unattended sync.
    expect(localStorage.getItem('gachagremlin:selectedGame')).toBe('zzz');
    expect(getActiveUid('genshin')).toBe('main');
  });

  it('fill-if-absent still populates prefs and activeUid that are missing', () => {
    seed();
    const backup = exportAll();

    localStorage.clear(); // the case this whole feature exists for: cleared cache

    importBackup(backup, { viewState: 'fill-if-absent' });
    expect(localStorage.getItem('gachagremlin:selectedGame')).toBe('hsr');
    // Without this, the accounts come back but the Wishes tab renders empty.
    expect(getActiveUid('genshin')).toBe('alt');
    expect(loadAccount('genshin', 'main')?.items.map((i) => i.id)).toEqual(['1', '2']);
  });

  it('fill-if-absent never affects pulls or reminders — only view state', () => {
    toggleReminder('genshin', 'a');
    importPayload(makePayload({ uid: 'main', items: [item('1')] }));
    const backup = exportAll();
    toggleReminder('genshin', 'b');
    importPayload(makePayload({ uid: 'main', items: [item('5')] }));

    importBackup(backup, { viewState: 'fill-if-absent' });
    expect(loadAccount('genshin', 'main')?.items.map((i) => i.id)).toEqual(['1', '5']);
    expect(listReminders('genshin').sort()).toEqual(['a', 'b']);
  });
});

describe('schema version 2', () => {
  it('writes version 2 and still reads version 1', () => {
    seed();
    const old = exportAll();
    expect(old.schemaVersion).toBe(2);
    old.schemaVersion = 1;
    localStorage.clear();

    importBackup(old);
    expect(loadAccount('genshin', 'main')?.items.map((i) => i.id)).toEqual(['1', '2']);
  });

  it('refuses a version newer than its own and changes nothing', () => {
    seed();
    const newer = { ...exportAll(), schemaVersion: 3 };
    localStorage.clear();

    expect(() => importBackup(newer)).toThrow(UnsupportedBackupVersionError);
    expect(loadAccount('genshin', 'main')).toBeNull();
  });
});

describe('Endgame data', () => {
  const UID = '600000001';
  const at = (time: number) => () => time;
  const character = (id: number, name: string): RosterCharacter => ({
    id, name, level: 80, eidolon: 2, path: 'The Hunt', element: 'Quantum', rarity: 5,
    lightCone: { id: 23001, level: 80, superimposition: 1, name: 'In the Night', rarity: 5 },
  });
  const planOf = (period: number, ...team: string[]): Plan => ({ ...emptyPlan(period), team });
  /** Exports what `write` leaves in an otherwise empty browser. */
  function otherDevice(write: () => void) {
    const here = localStorage;
    vi.stubGlobal('localStorage', new MemoryStorage());
    write();
    const file = exportAll();
    vi.stubGlobal('localStorage', here);
    return file;
  }

  it('round-trips a Roster, its Hand marks and the Plans through a cleared cache', () => {
    saveRoster(UID, [character(1102, 'Seele')], at(100));
    setMark(UID, '1005', true, at(200));
    const plan: Plan = {
      ...planOf(1, '1102', '1005'),
      copies: { '1005': 'borrowed' },
      paths: { march7th: 'Preservation' },
      stages: { '1': ['1102', null, '1005', null], '7B': ['1102', null, null, null] },
      sides: { '7': '7B' },
    };
    savePlan(UID, plan, at(300));
    savePlan(UID, planOf(2, '1102'), at(400));
    const file = JSON.parse(JSON.stringify(exportAll()));

    localStorage.clear();
    importBackup(file);

    expect(loadRoster(UID)).toEqual({ importedAt: 100, characters: [character(1102, 'Seele')] });
    expect(loadMarks(UID)).toEqual({ '1005': { owned: true, at: 200 } });
    expect(loadPlan(UID, 1)).toEqual({ ...plan, editedAt: 300 });
    expect(loadPlan(UID, 2).team).toEqual(['1102']);
    expect(listAccounts('hsr').map((a) => a.uid)).toEqual([UID]);
  });

  it('takes the newer import whole, never a mix of the two', () => {
    const older = otherDevice(() => saveRoster(UID, [character(1001, 'March 7th')], at(100)));
    const newer = otherDevice(() => saveRoster(UID, [character(1102, 'Seele')], at(300)));
    saveRoster(UID, [character(1005, 'Kafka')], at(200));

    importBackup(older); // restoring an old file
    expect(loadRoster(UID)?.characters.map((c) => c.name)).toEqual(['Kafka']);

    importBackup(newer);
    expect(loadRoster(UID)?.characters.map((c) => c.name)).toEqual(['Seele']);
  });

  it('takes the latest mark or unmark of each character', () => {
    const file = otherDevice(() => {
      saveRoster(UID, [], at(1));
      setMark(UID, 'a', true, at(100)); // older than the unmark here
      setMark(UID, 'b', false, at(400)); // newer than the mark here
      setMark(UID, 'c', true, at(100)); // only there
    });
    setMark(UID, 'a', false, at(200));
    setMark(UID, 'b', true, at(300));
    setMark(UID, 'd', true, at(100));

    importBackup(file);

    expect(loadMarks(UID)).toEqual({
      a: { owned: false, at: 200 },
      b: { owned: false, at: 400 },
      c: { owned: true, at: 100 },
      d: { owned: true, at: 100 },
    });
  });

  it('keeps cleared Hand marks cleared', () => {
    setMark(UID, 'a', true, at(100));
    const file = exportAll();
    clearRoster(UID, at(200));

    importBackup(file);

    expect(loadMarks(UID).a).toEqual({ owned: false, at: 200 });
  });

  it('keeps a cleared Roster cleared until a later import', () => {
    saveRoster(UID, [character(1102, 'Seele')], at(100));
    const before = exportAll();
    clearRoster(UID, at(200));

    importBackup(before);
    expect(loadRoster(UID)).toBeNull();

    importBackup(otherDevice(() => saveRoster(UID, [character(1005, 'Kafka')], at(300))));
    expect(loadRoster(UID)?.characters.map((c) => c.name)).toEqual(['Kafka']);
  });

  it('carries a clear to a device holding the older import', () => {
    const cleared = otherDevice(() => {
      saveRoster(UID, [], at(1));
      clearRoster(UID, at(200));
    });
    saveRoster(UID, [character(1102, 'Seele')], at(100));

    importBackup(cleared);

    expect(loadRoster(UID)).toBeNull();
  });

  it('takes the latest edit of a whole Plan, per period', () => {
    const file = otherDevice(() => {
      saveRoster(UID, [], at(1));
      savePlan(UID, planOf(1, 'older'), at(100));
      savePlan(UID, planOf(2), at(400)); // emptying a Plan is an edit
    });
    savePlan(UID, planOf(1, 'mine'), at(200));
    savePlan(UID, planOf(2, 'mine'), at(300));

    importBackup(file);

    expect(loadPlan(UID, 1).team).toEqual(['mine']);
    expect(loadPlan(UID, 2)).toMatchObject({ team: [], editedAt: 400 });
  });

  it('leaves this device alone when restoring a version 1 file', () => {
    saveRoster(UID, [character(1102, 'Seele')], at(100));
    savePlan(UID, planOf(1, '1102'), at(100));
    const file = exportAll();
    file.schemaVersion = 1;
    delete file.games.hsr.endgame;

    importBackup(file);

    expect(loadRoster(UID)?.characters).toHaveLength(1);
    expect(loadPlan(UID, 1).team).toEqual(['1102']);
  });

  it('brings a Roster back to the account it belongs to without switching to it', () => {
    const file = otherDevice(() => saveRoster(UID, [character(1102, 'Seele')], at(100)));
    delete file.games.hsr.accounts[UID];
    saveRoster('700000001', [], at(50));

    importBackup(file, { viewState: 'fill-if-absent' });

    expect(listAccounts('hsr').map((a) => a.uid)).toEqual([UID, '700000001']);
    expect(getActiveUid('hsr')).toBe('700000001');
  });

  it('backs up only what belongs to an account, so Shared rosters stay on this device', () => {
    saveRoster(UID, [character(1102, 'Seele')], at(100));
    // Stands in for a Shared roster, which has a name and no account.
    localStorage.setItem('gachagremlin:shared:hsr:Friend', JSON.stringify({ characters: [character(1005, 'Kafka')] }));

    const file = exportAll();

    expect(Object.keys(file.games.hsr.endgame ?? {})).toEqual([UID]);
    expect(JSON.stringify(file)).not.toMatch(/Friend|Kafka/);
  });

  it('ignores damaged entries', () => {
    const file = exportAll();
    file.games.hsr.endgame = {
      [UID]: {
        roster: { importedAt: 'soon', characters: [] },
        marks: { a: null, b: { owned: true } },
        plans: { 1: { period: 1, editedAt: 5 } },
      },
    } as never;

    importBackup(file);

    expect(loadRoster(UID)).toBeNull();
    expect(loadMarks(UID)).toEqual({});
    expect(loadPlan(UID, 1).editedAt).toBe(0);
  });

  it('fails the restore when the browser can\u2019t store it, so a sync doesn\u2019t push without it', () => {
    saveRoster(UID, [character(1102, 'Seele')], at(100));
    const file = exportAll();
    localStorage.clear();
    const set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key, value) => {
      if (key.startsWith('gachagremlin:roster:')) throw new Error('quota');
      set(key, value);
    };

    expect(() => importBackup(file)).toThrow(/couldn.t store/i);
  });
});
