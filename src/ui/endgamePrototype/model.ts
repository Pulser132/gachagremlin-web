// PROTOTYPE (throwaway): in-memory planner rules shared by the three layouts. Nothing persists.
import { PORTRAIT_CONFIGS } from '../../data/wishes/portraits/config.ts';
import { CHARS, CONES, FORMS } from './data.ts';

export type Source = 'own' | 'trial' | 'borrowed';
export type StageId = '1' | '2' | '3' | '4' | '5' | '6' | '7A' | '7B' | '8' | '9' | '10' | '11' | '12';
export interface Held { level: number; eid: number; cone?: { id: number; rank: number; level: number } }
export interface Plan {
  id: string;
  label: string;
  kind: 'own' | 'custom' | 'past';
  who?: string;
  roster: Map<string, Held | null>; // null = hand mark, build unknown
  team: string[];
  source: Record<string, Source>;
  paths: { tb: string; march: string };
  stages: Record<StageId, (string | null)[]>;
  choice: '7A' | '7B';
}
export interface Char { key: string; name: string; rarity: number; path: string; element: string; icon: string }

export const PATHS = ['Destruction', 'The Hunt', 'Erudition', 'Harmony', 'Nihility', 'Preservation', 'Abundance', 'Remembrance', 'Elation'];
export const ELEMENTS = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'];
export const BANNED_PATHS = ['The Hunt'];
export const BANNED_ELEMENTS = ['Imaginary'];
const keyOf = (name: string) => CHARS.find((c) => c.name === name)!.key;
export const TRIAL = new Set(['Phainon', 'Saber', 'Lingsha', 'Robin'].map(keyOf));
export const FORTUNE = new Set(['Himeko • Nova', 'Castorice', 'The Herta', 'Lingsha', 'Yunli', 'Jingliu', 'Jing Yuan', 'Bronya', 'Bailu', 'Hanya'].map(keyOf));
export const FAIRWIND = new Set(['Silver Wolf LV.999', 'Ashveil', 'Boothill', 'Rappa'].map(keyOf));
export const STAGE_IDS: StageId[] = ['1', '2', '3', '4', '5', '6', '7A', '7B', '8', '9', '10', '11', '12'];
export const isElite = (s: StageId) => !['1', '2', '4', '6'].includes(s);

export function charOf(plan: Plan, key: string): Char {
  if (key === 'tb' || key === 'march') {
    const forms = FORMS[key];
    const f = forms.find((x) => x.path === plan.paths[key]) ?? forms[0];
    return { key, name: key === 'tb' ? 'Trailblazer' : 'March 7th', rarity: key === 'tb' ? 5 : 4, path: f.path, element: f.element, icon: f.icon };
  }
  const c = CHARS.find((x) => x.key === key)!;
  return { ...c, icon: c.name };
}
export const allKeys = () => ['tb', 'march', ...CHARS.map((c) => c.key)];
export const iconUrl = (name: string, kind: 'character' | 'lightcone' = 'character') => PORTRAIT_CONFIGS.hsr!.urlForName(name, kind);

export const owned = (p: Plan, k: string) => p.roster.has(k);
export const banned = (p: Plan, k: string): string | null => {
  if (FAIRWIND.has(k)) return null;
  const c = charOf(p, k);
  if (BANNED_PATHS.includes(c.path)) return `${c.path} is banned`;
  if (BANNED_ELEMENTS.includes(c.element)) return `${c.element} is banned`;
  return null;
};
export const activeStages = (p: Plan): StageId[] => STAGE_IDS.filter((s) => s !== '7A' && s !== '7B' ? true : s === p.choice);
export const stagesOf = (p: Plan, k: string) => activeStages(p).filter((s) => p.stages[s].includes(k));
export const uses = (p: Plan, k: string) => activeStages(p).reduce((n, s) => n + p.stages[s].filter((x) => x === k).length, 0);
export const sourceOf = (p: Plan, k: string): Source => p.source[k] ?? (owned(p, k) ? 'own' : TRIAL.has(k) ? 'trial' : 'own');

export function conflicts(p: Plan, k: string): string[] {
  if (p.kind === 'past') return [];
  const out: string[] = [];
  const at = p.team.indexOf(k);
  const b = banned(p, k);
  if (b) out.push(b);
  if (sourceOf(p, k) === 'own' && !owned(p, k)) out.push('Not owned, on trial or borrowed');
  if (at >= 24) out.push('Over the 24-character limit');
  if (uses(p, k) > 2) out.push(`Used ${uses(p, k)} times (limit 2)`);
  if (activeStages(p).some((s) => p.stages[s].filter((x) => x === k).length > 1)) out.push('Twice on one stage');
  if (sourceOf(p, k) === 'borrowed' && p.team.filter((x) => sourceOf(p, x) === 'borrowed').indexOf(k) > 0) out.push('Only one borrowed character');
  return out;
}
export const conflictList = (p: Plan) => p.team.flatMap((k) => conflicts(p, k).map((why) => ({ key: k, why })));
export const filled = (p: Plan) => activeStages(p).reduce((n, s) => n + p.stages[s].filter(Boolean).length, 0);

export interface Toast { text: string; undo?: () => void }
export const ui = {
  plan: 'mine', // shared, so the board shows the plan being edited
  toast: null as Toast | null,
  held: null as string | null, // character picked up, waiting for a slot
  rerender: () => {},
};

function snapshot(p: Plan) {
  const team = [...p.team];
  const stages = Object.fromEntries(STAGE_IDS.map((s) => [s, [...p.stages[s]]])) as Plan['stages'];
  return () => { p.team = team; p.stages = stages; ui.toast = null; ui.rerender(); };
}
export function addToTeam(p: Plan, k: string) {
  if (!p.team.includes(k)) p.team.push(k);
  ui.rerender();
}
export function removeFromTeam(p: Plan, k: string) {
  const undo = snapshot(p);
  const where = STAGE_IDS.filter((s) => p.stages[s].includes(k));
  p.team = p.team.filter((x) => x !== k);
  for (const s of where) p.stages[s] = p.stages[s].map((x) => (x === k ? null : x));
  if (ui.held === k) ui.held = null;
  ui.toast = { text: `${charOf(p, k).name} removed${where.length ? ` from stages ${where.join(', ')}` : ' from the team'}`, undo };
  ui.rerender();
}
export const toggleTeam = (p: Plan, k: string) => (p.team.includes(k) ? removeFromTeam(p, k) : addToTeam(p, k));
export function place(p: Plan, k: string, s: StageId, i: number) {
  if (!p.team.includes(k)) p.team.push(k);
  p.stages[s][i] = k;
  ui.rerender();
}
export function clearSlot(p: Plan, s: StageId, i: number) { p.stages[s][i] = null; ui.rerender(); }

function emptyStages(): Plan['stages'] {
  return Object.fromEntries(STAGE_IDS.map((s) => [s, [null, null, null, null]])) as Plan['stages'];
}
function fakeRoster(seed: number): Plan['roster'] {
  const m = new Map<string, Held | null>();
  allKeys().forEach((k, i) => {
    const h = (i * 37 + seed * 11) % 10;
    if (h > 6) return;
    const path = k === 'tb' ? 'Remembrance' : k === 'march' ? 'Preservation' : CHARS.find((c) => c.key === k)!.path;
    const fit = CONES.filter((c) => c.path === path);
    m.set(k, h === 6 ? null : { level: 80, eid: h % 3, cone: { id: fit[(i + seed) % fit.length].id, rank: 1 + (h % 3), level: 80 } });
  });
  return m;
}
// The real sample response is gitignored; use it when this machine has it.
const samples = import.meta.glob<{ default: { data: { avatar_list: any[] } } }>('../../../dev_sample/sample.json', { eager: true });
function myRoster(): Plan['roster'] {
  const list = Object.values(samples)[0]?.default.data.avatar_list;
  if (!list) return fakeRoster(1);
  const m = new Map<string, Held | null>();
  for (const a of list) {
    const k = a.id >= 8000 ? 'tb' : a.id === 1001 || a.id === 1224 ? 'march' : String(a.id);
    if (!allKeys().includes(k)) continue;
    m.set(k, { level: a.level, eid: a.rank, cone: a.equip ? { id: a.equip.id, rank: a.equip.rank, level: a.equip.level } : undefined });
  }
  return m;
}
function seeded(p: Plan, howMany: number, stageCount: number) {
  const pool = [...TRIAL, ...allKeys().filter((k) => owned(p, k) && !TRIAL.has(k))];
  p.team = [...pool.filter((k) => !banned(p, k)).slice(0, howMany - 1), ...pool.filter((k) => banned(p, k)).slice(0, 1)];
  let n = 0;
  for (const s of activeStages(p).slice(0, stageCount)) for (let i = 0; i < 4; i++) p.stages[s][i] = p.team[n++ % p.team.length] ?? null;
  return p;
}
const base = (id: string, label: string, kind: Plan['kind'], roster: Plan['roster'], who?: string): Plan => ({
  id, label, kind, who, roster, team: [], source: {}, paths: { tb: 'Remembrance', march: 'Preservation' }, stages: emptyStages(), choice: '7A',
});
export const PLANS: Plan[] = [
  seeded(base('mine', 'My plan · Period 1', 'own', myRoster()), 18, 4),
  seeded(base('kai', 'Kai’s plan · Period 1', 'custom', fakeRoster(4), 'Kai'), 9, 1),
  seeded(base('past', 'Period 0 (ended, sample)', 'past', myRoster()), 24, 12),
];
