/**
 * The text a Roster or a Custom plan is passed on as, and reading it back. Errors are plain
 * strings shown verbatim in the paste dialog. Terms are as in CONTEXT.md.
 */
import { PATHS, type Element, type Path, type PeriodRecord, type ShownPeriod } from './periods.ts';
import { emptyPlan, readStages, type Copy, type Plan } from './plan.ts';
import { formsByKey } from './roster.ts';
import type { RosterCharacter, RosterLightCone } from './rosterImport.ts';
import type { HandMarks } from './rosterStore.ts';

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

const VERSION = 1;
const KINDS = { 'hsr-roster': 'Roster', 'hsr-plan': 'Plan' };
type Kind = keyof typeof KINDS;

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const DAMAGED = 'That text is incomplete or damaged. Copy all of it again.';

function envelope(kind: Kind, body: Fields): string {
  return JSON.stringify({ gachagremlin: kind, version: VERSION, ...body });
}

function openEnvelope(text: string, kind: Kind): Parsed<Fields> {
  const what = KINDS[kind];
  const trimmed = text.trim();
  if (!trimmed) return fail('Paste the text into the box first.');
  const foreign = fail(`That isn't a ${what} copied from GachaGremlin.`);
  let root: unknown;
  try {
    root = JSON.parse(trimmed);
  } catch {
    return trimmed.startsWith('{"gachagremlin"') ? fail(DAMAGED) : foreign;
  }
  if (!isObject(root) || typeof root.gachagremlin !== 'string') return foreign;
  if (root.gachagremlin !== kind) {
    const other = KINDS[root.gachagremlin as Kind];
    return other ? fail(`That is a ${other}, not a ${what}. Use "Paste a ${other.toLowerCase()}".`) : foreign;
  }
  if (root.version !== VERSION) {
    return fail('That was copied from a newer version of GachaGremlin. Reload this page and try again.');
  }
  return { ok: true, value: root };
}

/** Every owned character: the imported ones as they are, then the Hand-marked
 * ones, in their original Path, with no build. */
export function rosterText(imported: readonly RosterCharacter[], marks: HandMarks): string {
  const forms = formsByKey(imported);
  const importedIds = new Set(imported.map((c) => c.id));
  const marked = Object.entries(marks).flatMap(([key, mark]) => {
    const all = forms.get(key);
    if (!mark?.owned || !all || all.some((f) => importedIds.has(f.id))) return [];
    const { id, name, path, element, rarity } = all[0];
    return [{ id, name, path, element, rarity, buildUnknown: true as const }];
  });
  return envelope('hsr-roster', { characters: [...imported, ...marked] });
}

function lightCone(raw: unknown): RosterLightCone | null | undefined {
  if (raw === null) return null;
  if (!isObject(raw)) return undefined;
  const { id, level, superimposition, name, rarity } = raw;
  if (!isNumber(id) || !isNumber(level) || !isNumber(superimposition) || !isNumber(rarity)) return undefined;
  return typeof name === 'string' ? { id, level, superimposition, name, rarity } : undefined;
}

function character(raw: unknown): RosterCharacter | null {
  if (!isObject(raw)) return null;
  const { id, name, rarity } = raw;
  if (!isNumber(id) || !isNumber(rarity) || typeof name !== 'string') return null;
  const path = typeof raw.path === 'string' ? (raw.path as Path) : null;
  const element = typeof raw.element === 'string' ? (raw.element as Element) : null;
  if (raw.buildUnknown === true) {
    return { id, level: 0, eidolon: 0, name, path, element, rarity, lightCone: null, buildUnknown: true };
  }
  const { level, eidolon } = raw;
  const cone = lightCone(raw.lightCone);
  if (!isNumber(level) || !isNumber(eidolon) || cone === undefined) return null;
  return { id, level, eidolon, name, path, element, rarity, lightCone: cone };
}

export function parseRosterText(text: string): Parsed<RosterCharacter[]> {
  const opened = openEnvelope(text, 'hsr-roster');
  if (!opened.ok) return opened;
  const list = opened.value.characters;
  if (!Array.isArray(list)) return fail(DAMAGED);
  if (!list.length) return fail('That Roster has no characters in it.');
  const characters = list.map(character);
  if (characters.includes(null)) return fail(DAMAGED);
  return { ok: true, value: characters as RosterCharacter[] };
}

export function planText({ period, team, copies, paths, stages, sides }: Plan): string {
  return envelope('hsr-plan', { plan: { period, team, copies, paths, stages, sides } });
}

const COPIES: Copy[] = ['own', 'trial', 'borrowed'];

/** A character key (`RosterEntry.key`). */
const isKey = (value: unknown): value is string =>
  typeof value === 'string' && /^(\d+|trailblazer|march7th)$/.test(value);

/** The entries of `raw` that are a character's and whose value is wanted. */
function byCharacter<T>(raw: unknown, wanted: readonly T[]): Partial<Record<string, T>> {
  const entries = Object.entries(isObject(raw) ? raw : {});
  return Object.fromEntries(entries.filter(([key, value]) => isKey(key) && wanted.includes(value as T))) as Partial<
    Record<string, T>
  >;
}

export function parsePlanText(text: string): Parsed<Plan> {
  const opened = openEnvelope(text, 'hsr-plan');
  if (!opened.ok) return opened;
  const { plan } = opened.value;
  if (!isObject(plan) || !Array.isArray(plan.team)) return fail(DAMAGED);
  const { period } = plan;
  if (!isNumber(period) || !Number.isInteger(period) || period < 1) return fail(DAMAGED);
  const sides = Object.entries(isObject(plan.sides) ? plan.sides : {});
  return {
    ok: true,
    value: {
      ...emptyPlan(period),
      team: [...new Set(plan.team.filter(isKey))],
      copies: byCharacter(plan.copies, COPIES),
      paths: byCharacter(plan.paths, PATHS),
      stages: readStages(plan.stages, isKey),
      sides: Object.fromEntries(sides.filter((side): side is [string, string] => typeof side[1] === 'string')),
    },
  };
}

/** Why a Plan for this period can't be brought in, or null if it can: only the
 * current period's, and the next one's once it has a record. */
export function refusedPeriod(period: number, current: ShownPeriod, records: readonly PeriodRecord[]): string | null {
  const next = records.some((r) => r.number === current.number + 1) ? current.number + 1 : null;
  if (period === current.number || period === next) return null;
  if (period < current.number) return `Period ${period} has ended, so its Plan can't be brought in.`;
  const taken = next ? `Periods ${current.number} and ${next}` : `Period ${current.number}`;
  return `Period ${period} is too far ahead: only a Plan for ${taken} can be brought in.`;
}
