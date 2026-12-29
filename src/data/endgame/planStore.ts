/**
 * Each Star Rail UID's Plans, one per Challenge period, together under
 * `gachagremlin:plans:hsr:<uid>`.
 */
import { emptyPlan, STAGE_SIZE, type Plan, type Slots } from './plan.ts';

const plansKey = (uid: string) => `gachagremlin:plans:hsr:${uid}`;

function loadPlans(uid: string): Record<number, Plan> {
  try {
    const plans = JSON.parse(localStorage.getItem(plansKey(uid)) ?? 'null') as Record<number, Plan> | null;
    return plans && typeof plans === 'object' ? plans : {};
  } catch {
    return {}; // corrupt entry or storage unavailable
  }
}

const isKey = (value: unknown): value is string => typeof value === 'string';

/** An empty Plan if nothing has been saved for the period. Anything damaged in
 * a stored one is left out, so that it can't stop the tab from drawing. */
export function loadPlan(uid: string, period: number): Plan {
  const stored = loadPlans(uid)[period];
  if (!stored || !Array.isArray(stored.team)) return emptyPlan(period);
  const stages = Object.entries(stored.stages ?? {}).map(([id, slots]): [string, Slots] => [
    id,
    Array.from({ length: STAGE_SIZE }, (_, i) => (Array.isArray(slots) && isKey(slots[i]) ? slots[i] : null)),
  ]);
  return {
    ...emptyPlan(period),
    editedAt: stored.editedAt ?? 0,
    team: stored.team.filter(isKey),
    copies: stored.copies ?? {},
    paths: stored.paths ?? {},
    stages: Object.fromEntries(stages),
    sides: stored.sides ?? {},
  };
}

export function hasPlans(uid: string): boolean {
  return Object.keys(loadPlans(uid)).length > 0;
}

/** False if the browser couldn't store it. */
export function savePlan(uid: string, plan: Plan, now: () => number = Date.now): boolean {
  try {
    const plans = { ...loadPlans(uid), [plan.period]: { ...plan, editedAt: now() } };
    localStorage.setItem(plansKey(uid), JSON.stringify(plans));
    return true;
  } catch {
    return false;
  }
}

export function deletePlans(uid: string): void {
  try {
    localStorage.removeItem(plansKey(uid));
  } catch {
    // storage unavailable — nothing persisted to remove
  }
}
