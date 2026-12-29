/**
 * Each Star Rail UID's Plans, one per Challenge period, together under
 * `gachagremlin:plans:hsr:<uid>`.
 */
import { emptyPlan, type Plan } from './plan.ts';

const plansKey = (uid: string) => `gachagremlin:plans:hsr:${uid}`;

function loadPlans(uid: string): Record<number, Plan> {
  try {
    const plans = JSON.parse(localStorage.getItem(plansKey(uid)) ?? 'null') as Record<number, Plan> | null;
    return plans && typeof plans === 'object' ? plans : {};
  } catch {
    return {}; // corrupt entry or storage unavailable
  }
}

/** An empty Plan if nothing has been saved for the period. */
export function loadPlan(uid: string, period: number): Plan {
  const plan = loadPlans(uid)[period];
  return plan && Array.isArray(plan.team) ? plan : emptyPlan(period);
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
