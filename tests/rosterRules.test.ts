import { describe, expect, it } from 'vitest';
import { PERIOD_RECORDS, type PeriodRecord } from '../src/data/endgame/periods.ts';
import { filterRoster, rosterEntries, type RosterEntry, type RosterFilters } from '../src/data/endgame/roster.ts';
import type { RosterCharacter } from '../src/data/endgame/rosterImport.ts';

const PERIOD_ONE = PERIOD_RECORDS[0];
const ALL: RosterFilters = { name: '', path: '', element: '', show: 'all' };

function imported(id: number, over: Partial<RosterCharacter> = {}): RosterCharacter {
  return { id, name: `Imported ${id}`, level: 80, eidolon: 0, path: null, element: null, rarity: 5, lightCone: null, ...over };
}

function find(entries: RosterEntry[], name: string): RosterEntry {
  const entry = entries.find((e) => e.name === name);
  if (!entry) throw new Error(`no ${name}`);
  return entry;
}

const names = (entries: RosterEntry[]) => entries.map((e) => e.name);

describe('rosterEntries', () => {
  it('shows the whole list, unowned, with no Roster', () => {
    const entries = rosterEntries(null, PERIOD_ONE);
    expect(entries.some((e) => e.owned)).toBe(false);
    expect(find(entries, 'Kafka')).toMatchObject({ path: 'Nihility', element: 'Lightning', rarity: 5 });
  });

  it('counts Trailblazer and March 7th once each', () => {
    const entries = rosterEntries([imported(8006), imported(1224)], null);
    expect(entries.filter((e) => e.name === 'Trailblazer')).toHaveLength(1);
    expect(entries.filter((e) => e.name === 'March 7th')).toHaveLength(1);
    expect(find(entries, 'Trailblazer').owned).toBe(true);
    expect(find(entries, 'March 7th').owned).toBe(true);
  });

  it('bans by Path or element, except a Fairwind Sailmate', () => {
    const entries = rosterEntries(null, PERIOD_ONE);
    expect(find(entries, 'Seele').banned).toBe(true); // The Hunt
    expect(find(entries, 'Welt').banned).toBe(true); // Imaginary
    expect(find(entries, 'Kafka').banned).toBe(false);
    expect(find(entries, 'Boothill')).toMatchObject({ banned: false, fairwind: true });
  });

  it('bans nobody in a period with no record', () => {
    expect(rosterEntries(null, null).some((e) => e.banned)).toBe(false);
  });

  it('marks the period roles, and a character can have two', () => {
    const entries = rosterEntries(null, PERIOD_ONE);
    expect(find(entries, 'Lingsha')).toMatchObject({ trial: true, fortune: true, fairwind: false });
    expect(find(entries, 'Kafka')).toMatchObject({ trial: false, fortune: false });
  });

  it('adds a character the list does not have from the import', () => {
    const stranger = imported(1999, { name: 'Nouveau', path: 'The Hunt', element: 'Ice', rarity: 4 });
    const entry = find(rosterEntries([stranger], PERIOD_ONE), 'Nouveau');
    expect(entry).toMatchObject({ path: 'The Hunt', element: 'Ice', rarity: 4, owned: true, banned: true, portrait: null });
  });

  it("uses the site's values once the list has the character", () => {
    const entry = find(rosterEntries([imported(1005, { name: 'Кафка', rarity: 4 })], null), 'Kafka');
    expect(entry).toMatchObject({ path: 'Nihility', rarity: 5, portrait: 'Kafka' });
  });

  describe('the Path of Trailblazer and March 7th', () => {
    const record = (over: Partial<PeriodRecord>): PeriodRecord => ({ number: 9, ...over });
    const path = (ids: number[], over: Partial<PeriodRecord>, name = 'Trailblazer') =>
      find(rosterEntries(ids.map((id) => imported(id)), record(over)), name);

    it('is the imported one when it is not banned', () => {
      expect(path([8006], {}).path).toBe('Harmony');
      expect(path([1224], {}, 'March 7th')).toMatchObject({ path: 'The Hunt', portrait: 'March 7th (The Hunt)' });
    });

    it('is the original with no import', () => {
      expect(path([], {})).toMatchObject({ path: 'Destruction', portrait: 'Trailblazer (Destruction)' });
      expect(path([], {}, 'March 7th').path).toBe('Preservation');
    });

    it('is the first unbanned one when the imported one is banned', () => {
      expect(path([8006], { bannedPaths: ['Harmony', 'Destruction'] })).toMatchObject({
        path: 'Preservation',
        banned: false,
        owned: true,
      });
    });

    it('stays imported, and banned, when every Path is banned', () => {
      const all = record({ bannedPaths: ['Destruction', 'Preservation', 'Harmony', 'Remembrance', 'Elation'] });
      const entry = find(rosterEntries([imported(8006)], all), 'Trailblazer');
      expect(entry).toMatchObject({ path: 'Harmony', banned: true });
    });
  });
});

describe('filterRoster', () => {
  const entries = () => rosterEntries([1005, 1102, 1009].map((id) => imported(id)), PERIOD_ONE);
  const filtered = (over: Partial<RosterFilters>) => names(filterRoster(entries(), { ...ALL, ...over }));

  it('filters by name, Path and element together', () => {
    expect(filtered({ name: 'kaf' })).toEqual(['Kafka']);
    expect(filtered({ path: 'Nihility', element: 'Lightning' }).sort()).toEqual(['Acheron', 'Kafka']);
    expect(filtered({ path: 'Nihility', element: 'Lightning', name: 'ach' })).toEqual(['Acheron']);
  });

  it('shows owned characters, banned or not', () => {
    expect(filtered({ show: 'owned' }).sort()).toEqual(['Asta', 'Kafka', 'Seele']);
  });

  it('shows as usable now what is owned or on trial, and not banned', () => {
    expect(filtered({ show: 'usable' }).sort()).toEqual(['Asta', 'Kafka', 'Lingsha', 'Phainon', 'Robin', 'Saber']);
  });

  it('shows banned characters, owned or not', () => {
    const banned = filtered({ show: 'banned' });
    expect(banned).toContain('Seele');
    expect(banned).toContain('Welt');
    expect(banned).not.toContain('Kafka');
  });

  it('puts usable characters first and banned ones last', () => {
    const all = filtered({});
    expect(all.indexOf('Asta')).toBeLessThan(all.indexOf('Acheron'));
    expect(all.indexOf('Acheron')).toBeLessThan(all.indexOf('Seele'));
  });
});
