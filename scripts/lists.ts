/**
 * Regenerates the committed lists: the Star Rail characters and Light Cones
 * (`src/data/endgame/`) and the portrait-name manifests
 * (`src/data/wishes/portraits/`).
 *
 * Run: `npm run gen:lists` (add `-- --force` to accept removals, or
 * `-- --summary-file <path>` to also write a machine-readable run summary —
 * the weekly CI workflow's input). If any list would lose an entry, nothing at
 * all is written.
 *
 * **Never** invoked by `npm run build`, or by anything else in the build. A
 * build must not touch the network; this is a by-hand (and weekly-CI) chore
 * whose whole output is a reviewable diff.
 *
 * Like scripts/smoke.ts it sends a descriptive User-Agent, because Fandom
 * 403s bot-like default UAs outside a browser.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GAME_KEYS } from '../src/data/wiki/games.ts';
import { PORTRAIT_CONFIGS } from '../src/data/wishes/portraits/config.ts';
import { fetchCharacters, fetchLightCones, renderCharacters, renderLightCones } from './characterLists.ts';
import { portraitConstName, renderManifest, sweepGame } from './portraits.ts';
import { BLOCKLIST_PATH, planList, summarise, type QueueSummary } from './reviewQueue.ts';
import type { GameKey } from '../src/types.ts';

export interface Blocklist {
  characters?: number[];
  lightcones?: number[];
  portraits?: Partial<Record<GameKey, string[]>>;
}

const fromRoot = (path: string) => new URL(`../${path}`, import.meta.url);

/**
 * The committed export, or null on a first run. Anything else — a truncated
 * write, a merge conflict, a renamed export — is a real failure: swallowing it
 * would make every entry read as new and hide any removal.
 */
async function readCommitted(url: URL, name: string): Promise<any> {
  if (!existsSync(fileURLToPath(url))) return null;
  const value = (await import(url.href))[name];
  if (!value) throw new Error(`${fileURLToPath(url)} does not export ${name}`);
  return value;
}

export interface Planned {
  summary: QueueSummary['lists'][number];
  path: URL;
  source: string;
}

async function planFile<T>(options: {
  label: string;
  path: string;
  constName: string;
  key: (entry: T) => string;
  describe: (entry: T) => string;
  fresh: T[];
  blocked: (string | number)[];
  render: (entries: T[]) => string;
  force: boolean;
}): Promise<Planned> {
  const { label, key, describe, render } = options;
  const path = fromRoot(options.path);
  const committedList: Iterable<T> | null = await readCommitted(path, options.constName);
  const keyed = (list: Iterable<T>) => new Map([...list].map((e) => [key(e), e]));
  const committed = committedList && keyed(committedList);
  const plan = planList(committed, keyed(options.fresh), new Set(options.blocked.map(String)), options.force);
  return {
    summary: summarise(label, committed, plan, describe),
    path,
    source: render([...plan.entries.values()]),
  };
}

const byId = (a: { id: number }, b: { id: number }) => a.id - b.id;

async function planAll(blocklist: Blocklist, force: boolean): Promise<Planned[]> {
  const planned: Planned[] = [];
  const today = new Date().toISOString().slice(0, 10);

  planned.push(
    await planFile({
      label: 'characters',
      path: 'src/data/endgame/characters.ts',
      constName: 'CHARACTERS',
      key: (c) => String(c.id),
      describe: (c) => `${c.name}, ${c.rarity}★ ${c.element} ${c.path}`,
      fresh: await fetchCharacters(today),
      blocked: blocklist.characters ?? [],
      render: (list) => renderCharacters(list.sort(byId)),
      force,
    }),
    await planFile({
      label: 'lightcones',
      path: 'src/data/endgame/lightcones.ts',
      constName: 'LIGHT_CONES',
      key: (c) => String(c.id),
      describe: (c) => `${c.name}, ${c.rarity}★ ${c.path}`,
      fresh: await fetchLightCones(),
      blocked: blocklist.lightcones ?? [],
      render: (list) => renderLightCones(list.sort(byId)),
      force,
    }),
  );

  for (const game of GAME_KEYS) {
    if (!PORTRAIT_CONFIGS[game]) continue;
    planned.push(
      await planFile<string>({
        label: `portraits/${game}`,
        path: `src/data/wishes/portraits/${game}.ts`,
        constName: portraitConstName(game),
        key: (name) => name,
        describe: (name) => name,
        fresh: [...(await sweepGame(game))],
        blocked: blocklist.portraits?.[game] ?? [],
        render: (names) => renderManifest(game, names),
        force,
      }),
    );
  }

  return planned;
}

export function parseArgs(argv: string[]): { force: boolean; summaryFile: string | null } {
  const force = argv.includes('--force');
  const flagIndex = argv.indexOf('--summary-file');
  const summaryFile = flagIndex === -1 ? null : (argv[flagIndex + 1] ?? null);
  return { force, summaryFile };
}

/** Writes every changed list, or none of them if any was refused. */
export function writeAll(planned: Planned[], write: (path: URL, source: string) => void): boolean {
  if (planned.some((p) => p.summary.refused)) return false;
  for (const { summary, path, source } of planned) {
    if (summary.added.length + summary.changed.length + summary.removed.length > 0) write(path, source);
  }
  return true;
}

async function main(argv: string[]): Promise<void> {
  const { force, summaryFile } = parseArgs(argv);
  const blocklist: Blocklist = JSON.parse(readFileSync(fromRoot(BLOCKLIST_PATH), 'utf8'));
  const planned = await planAll(blocklist, force);

  for (const { summary } of planned) {
    const { label, added, changed, removed } = summary;
    console.log(`${label}: +${added.length} ~${changed.length} -${removed.length}`);
    for (const e of added) console.log(`  + ${e}`);
    for (const e of changed) console.log(`  ~ ${e}`);
    for (const e of removed) console.log(`  - ${e}`);
  }

  if (!writeAll(planned, (path, source) => writeFileSync(path, source, 'utf8'))) {
    console.error('Nothing written: entries would be removed. Read them above; re-run with `--force` to accept.');
    process.exitCode = 1;
  }

  if (summaryFile) {
    const summary: QueueSummary = { lists: planned.map((p) => p.summary) };
    writeFileSync(summaryFile, JSON.stringify(summary, null, 2), 'utf8');
  }
}

// Importable for tests; only sweeps the wikis when run as a script.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
