import { describe, expect, it } from 'vitest';
import {
  parseLuaRows,
  releaseDate,
  releasedCharacters,
  renderCharacters,
  renderLightCones,
  toLightCones,
  type ReleaseInfo,
} from '../scripts/characterLists.ts';
import { CHARACTERS } from '../src/data/endgame/characters.ts';
import { PERIOD_RECORDS } from '../src/data/endgame/periods.ts';

const MODULE = `return {
	['Acheron'] = { rarity = '5', element = 'Lightning', path = 'Nihility', id = '1308' },
	['Firefly • Afterflare'] = { rarity = '5', element = 'Fire', path = 'Finality', name = 'Afterflare' },
	['Hearthlorn'] = { rarity = '5', element = 'Physical', path = 'Harmony' },
	['Topaz & Numby'] = { rarity = '5', element = 'Fire', path = 'The Hunt', id = '1112', name = 'Topaz' },
	['Topaz and Numby'] = { rarity = '5', element = 'Fire', path = 'The Hunt', id = '1112', name = 'Topaz' },
	-- Trailblazer
	['Trailblazer'] = { rarity = '5', element = 'Adaptive', path = 'Adaptive', id = '8001' },
	['Trailblazer (Destruction)'] = { rarity = '5', element = 'Physical', path = 'Destruction', id = '8001' },
	['Trailblazer/Destruction'] = { rarity = '5', element = 'Physical',path = 'Destruction', id = '8001', name = 'Trailblazer (Destruction)' },
	['Stelle (Destruction)'] = { rarity = '5', element = 'Physical', path = 'Destruction', id = '8002' },
	['Trailblazer (Finality)'] = { rarity = '5', element = 'Wind', path = 'Finality', id = '8011' },
	['March 7th'] = { rarity = '4', element = 'Ice', path = 'Preservation', id = '1001' },
	['March 7th (The Hunt)'] = { rarity = '4', element = 'Imaginary', path = 'The Hunt', id = '1224' },
}`;

const INFO: ReleaseInfo = {
  playable: new Set(['Acheron', 'Topaz & Numby', 'Trailblazer', 'March 7th']),
  // The main Trailblazer page is marked upcoming while one of its Paths is.
  upcoming: new Set(['Firefly • Afterflare', 'Hearthlorn', 'Trailblazer']),
  forms: new Map([
    ['Trailblazer/Destruction', '2023-04-26'],
    ['Trailblazer/Finality', null],
    ['March 7th/Preservation', '2023-04-26'],
    ['March 7th/The Hunt', '2027-01-15'],
  ]),
};

describe('releasedCharacters', () => {
  const list = releasedCharacters(parseLuaRows(MODULE), INFO, '2026-12-28');

  it('leaves out unreleased characters, whether or not they have an id', () => {
    expect(list.map((c) => c.id)).toEqual([1001, 1112, 1308, 8001, 8002]);
  });

  it('judges Trailblazer and March 7th per Path, not by the main page', () => {
    expect(list.find((c) => c.id === 8001)).toEqual({
      id: 8001, name: 'Trailblazer', path: 'Destruction', element: 'Physical', rarity: 5,
    });
    expect(list.some((c) => c.id === 8011 || c.id === 1224)).toBe(false);
  });

  it('lets a Path in on its release date', () => {
    const later = releasedCharacters(parseLuaRows(MODULE), INFO, '2027-01-15');
    expect(later.find((c) => c.id === 1224)).toMatchObject({ name: 'March 7th', path: 'The Hunt' });
  });

  it('keeps one entry per id, under the wiki page name rather than the short one', () => {
    expect(list.filter((c) => c.id === 1112).map((c) => c.name)).toEqual(['Topaz & Numby']);
  });

  it('refuses a released character with a Path the site does not know', () => {
    const rows = parseLuaRows("['Acheron'] = { rarity = '5', element = 'Lightning', path = 'Mystery', id = '1' },");
    expect(() => releasedCharacters(rows, INFO, '2026-12-28')).toThrow(/Mystery/);
  });
});

describe('releaseDate', () => {
  it('reads the infobox release date, and nothing from a blank one', () => {
    expect(releaseDate('|release_date   = 2024-07-31\n}}')).toBe('2024-07-31');
    expect(releaseDate('|release_date   = \n|release_date2 = 2024-07-31')).toBeNull();
  });
});

describe('toLightCones', () => {
  const rows = parseLuaRows(`
	['Amber (Light Cone)'] = { rarity = '3', path = 'Preservation', title = 'Amber', id = '20003' },
	['But the Battle Isn\\'t Over'] = { rarity = '5', path = 'Harmony', id = '23003' },
	['No Shifts on Rainy Days'] = { rarity = '5', path = 'Destruction' },
`);

  it('uses the display title, unescapes names and skips rows with no id', () => {
    expect(toLightCones(rows)).toEqual([
      { id: 20003, name: 'Amber', rarity: 3, path: 'Preservation' },
      { id: 23003, name: "But the Battle Isn't Over", rarity: 5, path: 'Harmony' },
    ]);
  });
});

describe('rendering', () => {
  it('writes one entry per line, quoting apostrophes', () => {
    expect(renderLightCones([{ id: 23003, name: "Isn't", rarity: 5, path: 'Harmony' }])).toContain(
      '  { id: 23003, name: "Isn\'t", rarity: 5, path: \'Harmony\' },\n',
    );
    expect(
      renderCharacters([{ id: 1308, name: 'Acheron', path: 'Nihility', element: 'Lightning', rarity: 5 }]),
    ).toContain("  { id: 1308, name: 'Acheron', path: 'Nihility', element: 'Lightning', rarity: 5 },\n");
  });
});

describe('the committed character list', () => {
  it('names every special character in the period records', () => {
    const ids = new Set(CHARACTERS.map((c) => c.id));
    for (const record of PERIOD_RECORDS) {
      const special = [...(record.trial ?? []), ...(record.fortune ?? []), ...(record.fairwind ?? [])];
      expect(special.filter((id) => !ids.has(id))).toEqual([]);
    }
  });
});
