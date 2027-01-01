/**
 * The characters the Roster pane shows: the generated list plus anything the
 * import has that the list doesn't, each with what one Challenge period says
 * about them. Terms are as in CONTEXT.md.
 */
import { CHARACTERS } from './characters.ts';
import type { Element, Path, PeriodRecord } from './periods.ts';
import type { RosterCharacter } from './rosterImport.ts';
import type { HandMarks } from './rosterStore.ts';

export interface RosterEntry {
  /** One per character: an id, or a name for the two with several Paths. */
  key: string;
  name: string;
  path: Path | null;
  /** Every Path they can be given; more than one for Trailblazer and March 7th. */
  paths: Path[];
  element: Element | null;
  rarity: number;
  /** Portrait file name; null for a character the site doesn't know. */
  portrait: string | null;
  /** In the import or marked by hand. */
  owned: boolean;
  /** In the import, so there is no Hand mark to make or take back. */
  imported: boolean;
  banned: boolean;
  trial: boolean;
  fortune: boolean;
  fairwind: boolean;
}

export interface RosterFilters {
  name: string;
  path: Path | '';
  element: Element | '';
  show: 'all' | 'owned' | 'usable' | 'banned';
}

interface Form {
  id: number;
  name: string;
  path: Path | null;
  element: Element | null;
  rarity: number;
  listed: boolean;
}

/** The `RosterEntry.key` of a character id. Trailblazer's ids run from 8001 (an observed pattern). */
export function keyOf(id: number): string {
  if (id >= 8001 && id <= 8999) return 'trailblazer';
  return id === 1001 || id === 1224 ? 'march7th' : String(id);
}

/** Lowest id first, so the original Path leads. */
export function formsByKey(imported: readonly RosterCharacter[]): Map<string, Form[]> {
  const forms = new Map<number, Form>();
  for (const entry of CHARACTERS) forms.set(entry.id, { ...entry, listed: true });
  for (const { id, name, path, element, rarity } of imported) {
    if (!forms.has(id)) forms.set(id, { id, name, path, element, rarity, listed: false });
  }
  const byKey = new Map<string, Form[]>();
  for (const form of [...forms.values()].sort((a, b) => a.id - b.id)) {
    const key = keyOf(form.id);
    byKey.set(key, [...(byKey.get(key) ?? []), form]);
  }
  return byKey;
}

function portraitName(key: string, form: Form): string | null {
  if (!form.listed) return null;
  if (key === 'trailblazer') return `Trailblazer (${form.path})`;
  return key === 'march7th' && form.path === 'The Hunt' ? `${form.name} (The Hunt)` : form.name;
}

/** Whether a Path or element is one the period bans, Fairwind aside. */
export function matchesBans(
  { path, element }: { path: Path | null; element: Element | null },
  record: PeriodRecord | null,
): boolean {
  return (
    (!!path && !!record?.bannedPaths?.includes(path)) || (!!element && !!record?.bannedElements?.includes(element))
  );
}

/** `imported` is null with no import; `record` is null when the period has none.
 * `chosen` is the Path a Plan has for a character with several. */
export function rosterEntries(
  imported: readonly RosterCharacter[] | null,
  record: PeriodRecord | null,
  marks: HandMarks = {},
  chosen: Partial<Record<string, Path>> = {},
): RosterEntry[] {
  const ownedIds = new Set((imported ?? []).map((c) => c.id));
  return [...formsByKey(imported ?? [])].map(([key, forms]) => {
    const has = (ids: number[] | undefined) => forms.some((f) => ids?.includes(f.id));
    const fairwind = has(record?.fairwind);
    const isBanned = (form: Form) => !fairwind && matchesBans(form, record);

    // The Plan's Path; else the imported one if it isn't banned, else the
    // first that isn't.
    const own = forms.find((f) => ownedIds.has(f.id));
    const form =
      forms.find((f) => chosen[key] && f.path === chosen[key]) ??
      [own, ...forms].find((f) => f && !isBanned(f)) ??
      own ??
      forms[0];

    return {
      key,
      name: form.name,
      path: form.path,
      paths: [...new Set(forms.flatMap((f) => (f.path ? [f.path] : [])))],
      element: form.element,
      rarity: form.rarity,
      portrait: portraitName(key, form),
      owned: !!own || !!marks[key]?.owned,
      imported: !!own,
      banned: isBanned(form),
      trial: has(record?.trial),
      fortune: has(record?.fortune),
      fairwind,
    };
  });
}

/** Usable ones first, then the unowned, then the banned. */
function availabilityRank(entry: RosterEntry): number {
  if (entry.banned) return 2;
  return entry.owned || entry.trial ? 0 : 1;
}

export function filterRoster(entries: RosterEntry[], { name, path, element, show }: RosterFilters): RosterEntry[] {
  const search = name.trim().toLowerCase();
  return entries
    .filter(
      (e) =>
        e.name.toLowerCase().includes(search) &&
        (!path || e.path === path) &&
        (!element || e.element === element) &&
        (show !== 'owned' || e.owned) &&
        (show !== 'usable' || availabilityRank(e) === 0) &&
        (show !== 'banned' || e.banned),
    )
    .sort((a, b) => availabilityRank(a) - availabilityRank(b) || b.rarity - a.rarity || a.name.localeCompare(b.name));
}
