/**
 * Builds the character and Light Cone lists from the Star Rail wiki's
 * `Module:Card/characters` and `Module:Card/lightcones`.
 *
 * The character module also holds unreleased characters. An ordinary one is
 * kept only if its page is in `Category:Playable Characters` and not in
 * `Category:Upcoming Characters`. Trailblazer and March 7th are judged per
 * Path instead, by the release date on each Path's own page: the main
 * Trailblazer page is marked upcoming while one Path is, and that Path already
 * has an id.
 */
import { api } from '../src/data/wiki/client.ts';
import { GAME_CONFIGS, USER_AGENT } from '../src/data/wiki/games.ts';
import type { CharacterEntry, LightConeEntry } from '../src/data/endgame/entries.ts';
import type { Element, Path } from '../src/data/endgame/periods.ts';
import { quote, sweep } from './portraits.ts';

const HOST = GAME_CONFIGS.hsr.host;

const PATHS: readonly string[] = [
  'Destruction', 'The Hunt', 'Erudition', 'Harmony', 'Nihility',
  'Preservation', 'Abundance', 'Remembrance', 'Elation', 'Finality',
];
const ELEMENTS: readonly string[] = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'];

export type LuaRow = { key: string } & Record<string, string>;

const STRING = `'((?:\\\\.|[^'\\\\])*)'`;
const ROW = new RegExp(`^\\s*\\[${STRING}\\]\\s*=\\s*\\{(.*)\\}`);
const FIELD = new RegExp(`(\\w+)\\s*=\\s*${STRING}`, 'g');
const unescape = (s: string) => s.replace(/\\(.)/g, '$1');

/** The `['Name'] = { field = 'value', … }` rows of a Lua data module. */
export function parseLuaRows(source: string): LuaRow[] {
  const rows: LuaRow[] = [];
  for (const line of source.split('\n')) {
    const row = ROW.exec(line);
    if (!row) continue;
    const fields = [...row[2].matchAll(FIELD)].map((m) => [m[1], unescape(m[2])]);
    rows.push({ ...Object.fromEntries(fields), key: unescape(row[1]) });
  }
  return rows;
}

export function releaseDate(wikitext: string): string | null {
  return /\|[ \t]*release_date[ \t]*=[ \t]*(\d{4}-\d{2}-\d{2})/.exec(wikitext)?.[1] ?? null;
}

export interface ReleaseInfo {
  playable: ReadonlySet<string>;
  upcoming: ReadonlySet<string>;
  /** Release date of each Path page, e.g. "March 7th/The Hunt". */
  forms: ReadonlyMap<string, string | null>;
}

/** Trailblazer's ids run from 8001 (an observed pattern). */
function formFamily(id: number, key: string): 'Trailblazer' | 'March 7th' | null {
  if (id >= 8001 && id <= 8999) return 'Trailblazer';
  return key.startsWith('March 7th') ? 'March 7th' : null;
}

function known<T extends string>(value: string, allowed: readonly string[], key: string): T {
  if (!allowed.includes(value)) throw new Error(`${key}: unknown Path or element "${value}"`);
  return value as T;
}

export function releasedCharacters(rows: LuaRow[], info: ReleaseInfo, today: string): CharacterEntry[] {
  const byId = new Map<number, CharacterEntry>();
  for (const row of rows) {
    const id = Number(row.id);
    // The "Adaptive" rows stand for every Path at once.
    if (!id || byId.has(id) || row.path === 'Adaptive') continue;

    const family = formFamily(id, row.key);
    if (family) {
      const released = info.forms.get(`${family}/${row.path}`);
      if (!released || released > today) continue;
    } else if (!info.playable.has(row.key) || info.upcoming.has(row.key)) {
      continue;
    }

    byId.set(id, {
      id,
      name: family ?? row.key,
      path: known<Path>(row.path, PATHS, row.key),
      element: known<Element>(row.element, ELEMENTS, row.key),
      rarity: Number(row.rarity),
    });
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

export function toLightCones(rows: LuaRow[]): LightConeEntry[] {
  const byId = new Map<number, LightConeEntry>();
  for (const row of rows) {
    const id = Number(row.id);
    if (!id || byId.has(id)) continue;
    byId.set(id, {
      id,
      name: row.title ?? row.key,
      rarity: Number(row.rarity),
      path: known<Path>(row.path, PATHS, row.key),
    });
  }
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

function render(constName: string, type: string, lines: string[]): string {
  return (
    `/** Generated from the wiki by \`npm run gen:lists\` — do not edit by hand. */\n` +
    `import type { ${type} } from './entries.ts';\n\n` +
    `export const ${constName}: readonly ${type}[] = [\n` +
    lines.map((line) => `  ${line},\n`).join('') +
    `];\n`
  );
}

export function renderCharacters(list: CharacterEntry[]): string {
  return render(
    'CHARACTERS',
    'CharacterEntry',
    list.map(
      (c) =>
        `{ id: ${c.id}, name: ${quote(c.name)}, path: '${c.path}', element: '${c.element}', rarity: ${c.rarity} }`,
    ),
  );
}

export function renderLightCones(list: LightConeEntry[]): string {
  return render(
    'LIGHT_CONES',
    'LightConeEntry',
    list.map((c) => `{ id: ${c.id}, name: ${quote(c.name)}, rarity: ${c.rarity}, path: '${c.path}' }`),
  );
}

// --- Network ---

async function query(params: Record<string, string | number>): Promise<any[]> {
  const pages: any[] = [];
  let cont: Record<string, string> = {};
  do {
    const data = await api(HOST, { action: 'query', ...params, ...cont }, USER_AGENT);
    pages.push(...(data.query?.pages ?? []));
    cont = data.continue;
  } while (cont);
  return pages;
}

const CONTENT = { prop: 'revisions', rvprop: 'content', rvslots: 'main' };
const contentOf = (page: any): string | undefined => page?.revisions?.[0]?.slots?.main?.content;

async function moduleRows(name: string): Promise<LuaRow[]> {
  const [page] = await query({ ...CONTENT, titles: `Module:Card/${name}` });
  const source = contentOf(page);
  if (!source) throw new Error(`${HOST}: Module:Card/${name} has no content`);
  return parseLuaRows(source);
}

async function category(name: string): Promise<Set<string>> {
  return new Set(await sweep(HOST, 'categorymembers', { cmtitle: `Category:${name}`, cmlimit: 500 }));
}

async function formDates(): Promise<Map<string, string | null>> {
  const pages = await query({
    ...CONTENT,
    generator: 'categorymembers',
    gcmtitle: 'Category:Adaptive Paths',
    gcmlimit: 50,
  });
  const dates = new Map<string, string | null>();
  for (const page of pages) {
    const source = contentOf(page);
    if (source !== undefined) dates.set(page.title, releaseDate(source));
  }
  return dates;
}

export async function fetchCharacters(today: string): Promise<CharacterEntry[]> {
  const rows = await moduleRows('characters');
  const info = {
    playable: await category('Playable Characters'),
    upcoming: await category('Upcoming Characters'),
    forms: await formDates(),
  };
  return releasedCharacters(rows, info, today);
}

export async function fetchLightCones(): Promise<LightConeEntry[]> {
  return toLightCones(await moduleRows('lightcones'));
}
