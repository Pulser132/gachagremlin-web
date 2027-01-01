/**
 * One account's Plan for one Challenge period, and the rules it is checked
 * against. Every change returns a new Plan and nothing is ever refused: a
 * broken rule shows as a Conflict. Terms are as in CONTEXT.md.
 */
import { DEFAULT_STAGES, type Path, type PeriodRecord, type Stage } from './periods.ts';
import type { RosterEntry } from './roster.ts';

export const TEAM_SIZE = 24;
export const STAGE_SIZE = 4;
export const MAX_USES = 2;

/** Which copy of a character is used, where the player has said. */
export type Copy = 'own' | 'trial' | 'borrowed';

/** A stage's four places. */
export type Slots = (string | null)[];

export interface Plan {
  period: number;
  editedAt: number;
  /** Character keys (`RosterEntry.key`), in the order picked. */
  team: string[];
  copies: Partial<Record<string, Copy>>;
  /** The Path of each team character who has several. */
  paths: Partial<Record<string, Path>>;
  /** By stage id. A stage nobody has been placed on may be missing. */
  stages: Record<string, Slots>;
  /** Chosen side per choice stage, e.g. { "7": "7B" }. */
  sides: Record<string, string>;
}

export function emptyPlan(period: number): Plan {
  return { period, editedAt: 0, team: [], copies: {}, paths: {}, stages: {}, sides: {} };
}

/** A layout's stages by number, so that a choice stage's sides stay together. */
export function stagesByNumber(layout: readonly Stage[] = DEFAULT_STAGES): Map<string, Stage[]> {
  const byNumber = new Map<string, Stage[]>();
  for (const stage of layout) {
    const number = String(parseInt(stage.id, 10));
    byNumber.set(number, [...(byNumber.get(number) ?? []), stage]);
  }
  return byNumber;
}

export function chosenSide(plan: Plan, number: string, sides: Stage[]): Stage {
  return sides.find((s) => s.id === plan.sides[number]) ?? sides[0];
}

/** The stage ids that are played: one side of each choice stage. */
function playedStages(plan: Plan, layout?: readonly Stage[]): string[] {
  return [...stagesByNumber(layout)].map(([number, sides]) => chosenSide(plan, number, sides).id);
}

export function slotsOf(plan: Plan, stageId: string): Slots {
  return plan.stages[stageId] ?? Array<string | null>(STAGE_SIZE).fill(null);
}

/** Stored or pasted stages, each made four places holding a key or nobody. */
export function readStages(raw: unknown, isKey: (value: unknown) => value is string): Record<string, Slots> {
  return Object.fromEntries(
    Object.entries(raw && typeof raw === 'object' ? raw : {}).map(([id, slots]): [string, Slots] => [
      id,
      Array.from({ length: STAGE_SIZE }, (_, i) => (Array.isArray(slots) && isKey(slots[i]) ? slots[i] : null)),
    ]),
  );
}

/** Stages with someone on them that the layout no longer has, in stage order.
 * They stay in the Plan but don't count toward anything. */
export function setAsideStages(
  plan: Plan,
  layout: readonly Stage[] = DEFAULT_STAGES,
): { id: string; keys: string[] }[] {
  const ids = new Set(layout.map((stage) => stage.id));
  return Object.entries(plan.stages)
    .filter(([id]) => !ids.has(id))
    .map(([id, slots]) => ({ id, keys: slots.filter((k): k is string => !!k) }))
    .filter(({ keys }) => keys.length > 0)
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
}

export function addToTeam(plan: Plan, key: string): Plan {
  return plan.team.includes(key) ? plan : { ...plan, team: [...plan.team, key] };
}

/** Also clears them from every stage, played or not. */
export function removeFromTeam(plan: Plan, key: string): Plan {
  const stages = Object.fromEntries(
    Object.entries(plan.stages).map(([id, slots]) => [id, slots.map((k) => (k === key ? null : k))]),
  );
  const copies = { ...plan.copies };
  delete copies[key];
  const paths = { ...plan.paths };
  delete paths[key];
  return { ...plan, team: plan.team.filter((k) => k !== key), copies, paths, stages };
}

/** The stages that have this character on them, in stage order: played, not
 * chosen or set aside, which is everything a removal clears. */
export function stagesWith(plan: Plan, key: string): string[] {
  return Object.keys(plan.stages)
    .filter((id) => slotsOf(plan, id).includes(key))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
}

/** `copy` null goes back to the default for the character. */
export function setCopy(plan: Plan, key: string, copy: Copy | null): Plan {
  if ((plan.copies[key] ?? null) === copy) return plan;
  const copies = { ...plan.copies };
  if (copy) copies[key] = copy;
  else delete copies[key];
  return { ...plan, copies };
}

export function choosePath(plan: Plan, key: string, path: Path): Plan {
  return plan.paths[key] === path ? plan : { ...plan, paths: { ...plan.paths, [key]: path } };
}

/** Fixes the Path of anyone who has just joined the team, so that a later
 * import doesn't change it. `entries` are the ones built from this Plan. */
export function withPaths(plan: Plan, entries: readonly RosterEntry[]): Plan {
  let next = plan;
  for (const { key, path, paths } of entries) {
    if (paths.length > 1 && path && plan.team.includes(key) && !plan.paths[key]) next = choosePath(next, key, path);
  }
  return next;
}

function setSlot(plan: Plan, stageId: string, index: number, key: string | null): Plan {
  const current = slotsOf(plan, stageId);
  if (current[index] === key) return plan;
  const slots = current.map((k, i) => (i === index ? key : k));
  return { ...plan, stages: { ...plan.stages, [stageId]: slots } };
}

export function place(plan: Plan, key: string, stageId: string, index: number): Plan {
  return setSlot(addToTeam(plan, key), stageId, index, key);
}

export function clearSlot(plan: Plan, stageId: string, index: number): Plan {
  return setSlot(plan, stageId, index, null);
}

export interface SlotRef {
  stage: string;
  index: number;
}

/** Moves one slot's character to another, swapping with anyone already there. */
export function moveSlot(plan: Plan, from: SlotRef, to: SlotRef): Plan {
  if (from.stage === to.stage && from.index === to.index) return plan;
  const moving = slotsOf(plan, from.stage)[from.index];
  const displaced = slotsOf(plan, to.stage)[to.index];
  return setSlot(setSlot(plan, from.stage, from.index, displaced), to.stage, to.index, moving);
}

export function chooseSide(plan: Plan, number: string, side: string): Plan {
  return plan.sides[number] === side ? plan : { ...plan, sides: { ...plan.sides, [number]: side } };
}

/** How many places a layout has to fill. */
export function totalSlots(layout?: readonly Stage[]): number {
  return stagesByNumber(layout).size * STAGE_SIZE;
}

export function uses(plan: Plan, key: string, layout?: readonly Stage[]): number {
  return playedStages(plan, layout)
    .flatMap((id) => slotsOf(plan, id))
    .filter((k) => k === key).length;
}

export function filledSlots(plan: Plan, layout?: readonly Stage[]): number {
  return playedStages(plan, layout)
    .flatMap((id) => slotsOf(plan, id))
    .filter(Boolean).length;
}

export function copyOf(plan: Plan, key: string, entry: RosterEntry | undefined): Copy {
  return plan.copies[key] ?? (!entry?.owned && entry?.trial ? 'trial' : 'own');
}

function banReason(entry: RosterEntry, record: PeriodRecord | null): string {
  const byPath = !!entry.path && !!record?.bannedPaths?.includes(entry.path);
  return `${byPath ? entry.path : entry.element} is banned`;
}

/** Marks a reason that rests on one of `ASSUMED_RULES`. */
function assumed(why: string, restsOnOne: boolean): string {
  return restsOnOne ? `${why} (assumed rule)` : why;
}

/** Why each team character breaks a rule; a character with no reason is left
 * out. A plan that is merely unfinished has none. */
export function conflicts(
  plan: Plan,
  record: PeriodRecord | null,
  entries: readonly RosterEntry[],
): Map<string, string[]> {
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const played = playedStages(plan, record?.stages);
  const borrowed = plan.team.filter((key) => copyOf(plan, key, byKey.get(key)) === 'borrowed');
  const own = plan.team.filter((key) => copyOf(plan, key, byKey.get(key)) === 'own');
  const found = new Map<string, string[]>();

  plan.team.forEach((key, at) => {
    const entry = byKey.get(key);
    const copy = copyOf(plan, key, entry);
    const why: string[] = [];
    const loan = copy !== 'own';
    if (entry?.banned) {
      why.push(assumed(banReason(entry, record), entry.paths.length > 1 || copy === 'borrowed'));
    }
    if ((copy === 'own' && !entry?.owned) || (copy === 'trial' && !entry?.trial)) {
      // Choosing "Your copy" can leave a character who is on trial here.
      why.push(copy === 'own' && entry?.trial ? 'Your copy is not owned' : 'Not owned, on trial or borrowed');
    }
    if (at >= TEAM_SIZE) {
      // Assumed if it is only loans taking places that put them over.
      const ownBefore = own.filter((k) => plan.team.indexOf(k) < at).length;
      why.push(assumed(`Over the ${TEAM_SIZE}-character limit`, loan || ownBefore < TEAM_SIZE));
    }
    const used = uses(plan, key, record?.stages);
    if (used > MAX_USES) why.push(assumed(`Used ${used} times (limit ${MAX_USES})`, loan || (entry?.paths.length ?? 0) > 1));
    for (const id of played) {
      if (slotsOf(plan, id).filter((k) => k === key).length > 1) why.push(`Twice on stage ${id}`);
    }
    if (borrowed.indexOf(key) > 0) why.push('Only one borrowed character');
    if (why.length) found.set(key, why);
  });
  return found;
}
