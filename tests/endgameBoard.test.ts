// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { PERIOD_RECORDS, type ShownPeriod } from '../src/data/endgame/periods.ts';
import { emptyPlan, type Plan } from '../src/data/endgame/plan.ts';
import { savePlan } from '../src/data/endgame/planStore.ts';
import { saveRoster } from '../src/data/endgame/rosterStore.ts';
import { ensureAccount, setActiveUid } from '../src/data/wishes/store.ts';
import { createEndgameState, redrawKeepingFocus, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';

const UID = '600000001';
const OTHER = '600000002';
const character = (id: number, extra: object = {}) => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 4, lightCone: null, ...extra,
});

let state: EndgameState;
let period: ShownPeriod;

/** Renders the tab, and again after each change, as the app does. */
function mount(): void {
  redrawKeepingFocus(document.body, () =>
    document.body.replaceChildren(renderEndgameView(period, 'America', state, mount)),
  );
}

const $ = <E extends Element = HTMLElement>(selector: string) => document.querySelector<E & HTMLElement>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const text = (selector: string) => $(selector)?.textContent ?? '';
const buttons = () => $$('button').map((b) => b.textContent);
const view = (name: string) => $$('.endgame-views button').find((b) => b.textContent === name)!;
const shown = (selector: string) => $$(`${selector} [aria-label]`).map((t) => t.getAttribute('aria-label')!.split(',')[0]);
const cards = () => $$('.endgame-board .endgame-stage');
const card = (id: string) => cards().find((c) => c.querySelector('h3')!.textContent === `Stage ${id}`)!;

const planFor = (extra: Partial<Plan>): Plan => ({ ...emptyPlan(1), ...extra });
/** Kafka and Sushang (banned) in the team; Kafka on stages 1 and 7B. */
const PLAN = planFor({
  team: ['1005', '1206'],
  stages: { '1': ['1005', null, null, null], '7A': ['1206', null, null, null], '7B': [null, '1005', null, null] },
  sides: { '7': '7B' },
});

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  state = createEndgameState();
  period = { number: 1, record: PERIOD_RECORDS[0], status: 'running' };
  ensureAccount('hsr', UID);
  saveRoster(UID, [
    character(1005, { lightCone: { id: 23006, level: 80, superimposition: 1, name: 'Patience Is All You Need', rarity: 5 } }),
    character(1206),
  ]);
  savePlan(UID, PLAN, () => 1000);
});

describe('the Edit / Board switch', () => {
  it('opens on Edit and swaps to the Board and back', () => {
    mount();
    expect(view('Edit').getAttribute('aria-pressed')).toBe('true');
    expect($('.endgame-board')).toBeNull();

    view('Board').click();
    expect(view('Board').getAttribute('aria-pressed')).toBe('true');
    expect($('.endgame-edit')).toBeNull();
    expect($('.endgame-tabs')).toBeNull();

    view('Edit').click();
    expect($('.endgame-edit')).not.toBeNull();
    expect($('.endgame-board')).toBeNull();
  });

  it('is not offered with no account, or for an ended period', () => {
    localStorage.clear();
    mount();
    expect($('.endgame-views')).toBeNull();

    ensureAccount('hsr', UID);
    savePlan(UID, PLAN, () => 1000);
    period = { number: 2, record: null, status: 'running' };
    state.viewing = 1;
    mount();
    expect(text('.endgame-period')).toBe('Period 1 · Ended');
    expect($('.endgame-views')).toBeNull();
  });
});

describe('the Board', () => {
  beforeEach(() => {
    mount();
    view('Board').click();
  });

  it('shows the Challenge team and its counts', () => {
    expect(shown('.endgame-strip')).toEqual(['Kafka', 'Sushang']);
    expect(text('.endgame-counts')).toBe('Challenge team 2/24 · Slots 2/48 · ⚠ 1 Conflict');
    expect(text('.endgame-strip')).toContain('The Hunt is banned');
  });

  it('shows a card per stage, with the chosen side only', () => {
    expect(cards().map((c) => c.querySelector('h3')!.textContent)).toEqual(
      ['1', '2', '3', '4', '5', '6', '7B', '8', '9', '10', '11', '12'].map((id) => `Stage ${id}`),
    );
    expect(shown(`.endgame-board .endgame-stage:nth-child(1)`)).toEqual([
      'Stage 1 slot 1: Kafka', 'Stage 1 slot 2: empty', 'Stage 1 slot 3: empty', 'Stage 1 slot 4: empty',
    ]);
    expect(card('7B').textContent).toContain('Kafka');
    expect(card('7B').textContent).toContain('Weaknesses: not announced');
    expect(card('7B').textContent).not.toContain('Sushang');
  });

  it('has no Import, Clear, Rename or Remove, and no Roster to pick from', () => {
    expect(buttons()).toEqual(["Isee's Odyssey", 'Edit', 'Board', 'Copy roster', 'Paste a plan']);
    expect($('.endgame-roster')).toBeNull();
    expect($('select[aria-label="Switch account (UID)"]')).not.toBeNull();
  });

  it('keeps the account switcher at a Difficulty with nothing announced', () => {
    state.difficulty = 2;
    mount();
    expect($('.endgame-account').closest('[hidden]')).toBeNull();
    expect($('.endgame-counts').closest('[hidden]')).not.toBeNull();
    expect($('.endgame-board').hidden).toBe(true);
  });

  it('lists Unused Light Cones', () => {
    expect($('.endgame-cones summary').textContent).toBe('Unused Light Cones');
  });

  it('stays on the Board when the account or Plan is switched', () => {
    ensureAccount('hsr', OTHER);
    setActiveUid('hsr', UID);
    mount();
    const select = $<HTMLSelectElement>('select[aria-label="Switch account (UID)"]');
    select.value = OTHER;
    select.dispatchEvent(new Event('change'));
    expect(shown('.endgame-strip')).toEqual([]);
    expect(cards()).toHaveLength(12);
  });
});

describe('Board changes nothing', () => {
  const stored = () => Object.fromEntries(Object.keys(localStorage).sort().map((k) => [k, localStorage.getItem(k)]));

  it('stores nothing, whatever is clicked, dragged or typed', () => {
    // Trailblazer joined without a saved Path, which Edit would fill in.
    savePlan(UID, planFor({ team: ['8001', '1005'], stages: { '1': ['8001', '1005', null, null] } }), () => 1000);
    state.view = 'board';
    const before = stored();
    mount();

    expect($$('[draggable="true"]')).toEqual([]);
    const dataTransfer = {
      types: ['application/x-gachagremlin-character'],
      getData: () => JSON.stringify({ key: '1005' }),
      setData: () => {},
    };
    for (const node of $$('.endgame-board *')) {
      node.click();
      node.dispatchEvent(Object.assign(new Event('drop', { bubbles: true, cancelable: true }), { dataTransfer }));
      node.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    }
    expect(stored()).toEqual(before);
  });

  it('drops a character picked up in Edit', () => {
    mount();
    $('[data-focus="team:1005"]').click();
    expect($('.endgame-holding')).not.toBeNull();
    view('Board').click();
    view('Edit').click();
    expect($('.endgame-holding')).toBeNull();
  });
});
