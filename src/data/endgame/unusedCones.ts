/**
 * The Unused Light Cones of a Challenge period: those equipped on Banned
 * characters, and who in the Challenge team could take them. Which ones are
 * listed depends on the Roster and the bans, never the Plan.
 */
import { CHARACTERS } from './characters.ts';
import { LIGHT_CONES } from './lightcones.ts';
import type { Path, PeriodRecord } from './periods.ts';
import { copyOf, type Copy, type Plan } from './plan.ts';
import { keyOf, matchesBans, rosterEntries, type RosterEntry } from './roster.ts';
import type { RosterCharacter, RosterLightCone } from './rosterImport.ts';
import type { HandMarks } from './rosterStore.ts';

export interface UnusedCone {
  name: string;
  rarity: number;
  superimposition: number;
  level: number;
  holder: string;
}

export interface ConeGroup {
  /** The Light Cone's Path; null for ones the list doesn't have. */
  path: Path | null;
  cones: UnusedCone[];
  /** Challenge team characters of that Path, in the order picked. */
  takers: { name: string; holds: string }[];
}

export interface UnusedCones {
  groups: ConeGroup[];
  /** Banned characters owned only by Hand mark, so with no known build. */
  unknown: string[];
}

const LOANS: Record<Exclude<Copy, 'own'>, string> = { trial: 'trial copy', borrowed: 'borrowed' };

const listedCone = (id: number) => LIGHT_CONES.find((c) => c.id === id);

const coneName = ({ id, name }: RosterLightCone) => listedCone(id)?.name ?? name;

/** The list's values take over from the import's once it has the character. */
const formOf = (id: number) => CHARACTERS.find((c) => c.id === id);

const hasBuild = (c: RosterCharacter) => !c.buildUnknown;

/** The imported character behind an entry. The import has one Path of
 * Trailblazer and March 7th; the others' builds are unknown. */
export function importedForm(
  entry: RosterEntry,
  imported: readonly RosterCharacter[],
): RosterCharacter | undefined {
  return imported.find((c) => hasBuild(c) && keyOf(c.id) === entry.key && (formOf(c.id) ?? c).path === entry.path);
}

export function coneLine(cone: RosterLightCone): string {
  return `${coneName(cone)} S${cone.superimposition}, Lv. ${cone.level}`;
}

/** What a Challenge team character brings, as far as the Roster says. */
function holds(entry: RosterEntry, copy: Copy, imported: readonly RosterCharacter[]): string {
  if (copy !== 'own') return LOANS[copy];
  if (!entry.owned) return 'not owned';
  const match = importedForm(entry, imported);
  if (!match) return 'Light Cone unknown';
  const cone = match.lightCone;
  return cone ? coneLine(cone) : 'nothing equipped';
}

/** `imported` is null with no import; `plan` is only read for the takers. */
export function unusedLightCones(
  imported: readonly RosterCharacter[] | null,
  record: PeriodRecord | null,
  marks: HandMarks,
  plan: Plan,
): UnusedCones {
  // Without the Plan's Paths, so that the list doesn't depend on them.
  const owned = rosterEntries(imported, record, marks);
  // Fairwind goes by character, whichever of their ids the record names.
  const fairwind = new Set(owned.filter((e) => e.fairwind).map((e) => e.key));

  const found = new Map<Path | null, UnusedCone[]>();
  for (const character of imported ?? []) {
    const { id, lightCone } = character;
    const form = formOf(id);
    if (!lightCone || fairwind.has(keyOf(id)) || !matchesBans(form ?? character, record)) continue;
    const cone = listedCone(lightCone.id);
    const path = cone?.path ?? null;
    found.set(path, [
      ...(found.get(path) ?? []),
      {
        name: coneName(lightCone),
        rarity: cone?.rarity ?? lightCone.rarity,
        superimposition: lightCone.superimposition,
        level: lightCone.level,
        holder: form?.name ?? character.name,
      },
    ]);
  }

  const entries = new Map(rosterEntries(imported, record, marks, plan.paths).map((e) => [e.key, e]));
  const team = plan.team.flatMap((key) => entries.get(key) ?? []).filter((e) => !e.banned);
  const groups = [...found]
    // By Path name, the unknown one last.
    .sort(([a], [b]) => (a === null ? 1 : b === null ? -1 : a.localeCompare(b)))
    .map(([path, cones]) => ({
      path,
      cones: cones.sort(
        (a, b) => b.rarity - a.rarity || b.superimposition - a.superimposition || a.holder.localeCompare(b.holder),
      ),
      takers: team
        .filter((e) => path !== null && e.path === path)
        .map((e) => ({ name: e.name, holds: holds(e, copyOf(plan, e.key, e), imported ?? []) })),
    }));

  const built = new Set((imported ?? []).filter(hasBuild).map((c) => keyOf(c.id)));
  return { groups, unknown: owned.filter((e) => e.banned && e.owned && !built.has(e.key)).map((e) => e.name) };
}
