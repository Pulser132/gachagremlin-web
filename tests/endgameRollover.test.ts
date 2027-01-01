// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import type { PeriodRecord, ShownPeriod } from '../src/data/endgame/periods.ts';
import { loadPlan, savePlan } from '../src/data/endgame/planStore.ts';
import { emptyPlan, type Plan } from '../src/data/endgame/plan.ts';
import { saveRoster } from '../src/data/endgame/rosterStore.ts';
import { ensureAccount } from '../src/data/wishes/store.ts';
import { createEndgameState, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';

const UID = '600000001';
const character = (id: number, extra: object = {}) => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 4, lightCone: null, ...extra,
});
const one: PeriodRecord = { number: 1, bannedElements: [] };
const two: PeriodRecord = { number: 2, bannedPaths: ['Nihility'], bannedElements: [] };

let state: EndgameState;
let current: ShownPeriod;
let records: PeriodRecord[];

/** Renders the tab, and again after each change, as the app does. */
function mount(): void {
  document.body.replaceChildren(renderEndgameView(current, 'America', state, mount, records));
}

const $ = <E extends Element = HTMLElement>(selector: string) => document.querySelector<E & HTMLElement>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const text = (selector: string) => $(selector)?.textContent ?? '';
const picker = () => $<HTMLSelectElement>('select[aria-label="Plan"]');
const options = () => [...(picker()?.options ?? [])].map((o) => o.textContent);
const rosterTile = (name: string) =>
  $$('.endgame-roster .endgame-tile').find((t) => t.getAttribute('aria-label')!.startsWith(`${name},`))!;

function pick(period: number): void {
  picker().value = String(period);
  picker().dispatchEvent(new Event('change'));
}

const planFor = (period: number, extra: Partial<Plan>): Plan => ({ ...emptyPlan(period), ...extra });

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  state = createEndgameState();
  records = [one];
  current = { number: 1, record: one, status: 'running' };
  ensureAccount('hsr', UID);
  // Kafka (Nihility), with a Light Cone, and Himeko
  saveRoster(UID, [
    character(1005, {
      eidolon: 2,
      lightCone: { id: 23006, level: 80, superimposition: 1, name: 'Patience Is All You Need', rarity: 5 },
    }),
    character(1003),
  ]);
});

describe('the next period', () => {
  it('is offered only once it has a record', () => {
    mount();
    expect(options()).toEqual(['Period 1', 'Paste a roster…']);
    records = [one, two];
    mount();
    expect(options()).toEqual(['Period 1', 'Period 2 (next)', 'Paste a roster…']);
    expect(picker().value).toBe('1');
  });

  it('drives the bans, and starts an empty Plan of its own', () => {
    records = [one, two];
    mount();
    rosterTile('Himeko').click();
    pick(2);
    expect(text('.endgame-period')).toBe('Period 2 · Upcoming');
    expect(text('.endgame-bans')).toContain('Nihility');
    expect(rosterTile('Kafka').getAttribute('aria-label')).toContain('banned');
    expect(text('.endgame-counts')).toContain('Challenge team 0/24');
    rosterTile('Kafka').click();
    expect(loadPlan(UID, 2).team).toEqual(['1005']);
    expect(loadPlan(UID, 1).team).toEqual(['1003']);
  });
});

describe('a record that arrives late with a different layout', () => {
  beforeEach(() => {
    savePlan(UID, planFor(2, {
      team: ['1005', '1003'],
      stages: { '1': ['1005', null, null, null], '7B': ['1005', '1003', null, null], '12': ['1005', null, null, null] },
      sides: { '7': '7B' },
    }));
    records = [one, { number: 2, stages: [{ id: '1', kind: 'normal' }, { id: '2', kind: 'normal' }] }];
    current = { number: 2, record: records[1], status: 'running' };
  });

  it('keeps the team and the stages that still exist, and says what it set aside', () => {
    mount();
    expect(text('.endgame-counts')).toBe('Challenge team 2/24 · Slots 1/8 · No Conflicts');
    expect(text('.endgame-setaside')).toBe(
      'Set aside, as this period has no such stage (still saved, not counted as uses): ' +
        'Stage 7B: Kafka, Himeko. Stage 12: Kafka.',
    );
    // A change saves the Plan with what was set aside still in it.
    rosterTile('Acheron').click();
    expect(loadPlan(UID, 2).stages['7B']).toEqual(['1005', '1003', null, null]);
    expect(loadPlan(UID, 2).stages['12']).toEqual(['1005', null, null, null]);
  });

  it('names the set-aside stages a removal clears, too', () => {
    mount();
    rosterTile('Kafka').click();
    expect(text('.endgame-undo')).toContain('Removed Kafka from the Challenge team and stages 1, 7B, 12.');
  });

  it('says nothing when every stage still exists', () => {
    current = { number: 2, record: null, status: 'running' };
    records = [one];
    mount();
    expect($('.endgame-setaside')).toBeNull();
  });
});

describe('past Plans', () => {
  beforeEach(() => {
    savePlan(UID, planFor(1, {
      team: ['1005', '1003'],
      stages: { '1': ['1005', '1003', null, null], '2': ['1005', '1005', null, null] },
      copies: { '1003': 'borrowed' },
    }), () => 5);
    records = [one, two];
    current = { number: 2, record: two, status: 'running' };
  });

  it('opens on the current period and lists past ones that have a Plan', () => {
    current = { number: 4, record: null, status: 'running' };
    mount();
    expect(picker().value).toBe('4');
    expect(options()).toEqual(['Period 4', 'Period 1 (past)', 'Paste a roster…']);
  });

  it('shows only who played which stage, with current Eidolons and Light Cones', () => {
    mount();
    pick(1);
    expect(text('.endgame-period')).toBe('Period 1 · Ended');
    expect($$('.endgame-stage')).toHaveLength(12);
    // Period one's record has no stages of its own, so the layout is borrowed.
    expect(text('.endgame-stages-label')).toBe('Preview, may change');
    const players = [...$$('.endgame-stage')[0].querySelectorAll('li')].map((li) => li.textContent);
    expect(players).toEqual([
      expect.stringMatching(/Kafka.*E2 · Patience Is All You Need S1, Lv\. 80$/),
      expect.stringMatching(/Himeko.*Borrowed$/),
      'Empty',
      'Empty',
    ]);
    // Read-only: no Conflicts, bans, Roster, team or Unused Light Cones, and nothing to press.
    expect(document.body.textContent).not.toMatch(/Conflict|banned/i);
    expect($('.endgame-roster, .endgame-team, .endgame-cones, .endgame-holding')).toBeNull();
    expect($('.endgame-stages button, .endgame-stages input')).toBeNull();
    expect(loadPlan(UID, 1).editedAt).toBe(5);
    pick(2);
    expect($('.endgame-roster')).not.toBeNull();
  });

  it('goes back to the current period for an account with no such Plan', () => {
    ensureAccount('hsr', '600000002');
    ensureAccount('hsr', UID);
    mount();
    pick(1);
    const accounts = $<HTMLSelectElement>('.uid-select');
    accounts.value = '600000002';
    accounts.dispatchEvent(new Event('change'));
    expect(text('.endgame-period')).toBe('Period 2 · Current');
  });
});
