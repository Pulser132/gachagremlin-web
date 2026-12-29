// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERIOD_RECORDS, type ShownPeriod } from '../src/data/endgame/periods.ts';
import { loadPlan } from '../src/data/endgame/planStore.ts';
import { saveRoster } from '../src/data/endgame/rosterStore.ts';
import { deleteAccount, ensureAccount } from '../src/data/wishes/store.ts';
import { createEndgameState, redrawKeepingFocus, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';

const UID = '600000001';
const OTHER = '600000002';
const character = (id: number) => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 4, lightCone: null,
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
const named = (selector: string, name: string) =>
  $$(selector).find((t) => t.getAttribute('aria-label')!.startsWith(`${name},`))!;
const rosterTile = (name: string) => named('.endgame-roster .endgame-tile', name);
const teamTile = (name: string) => named('.endgame-team .endgame-tile', name);
const slot = (stage: string, index: number) => $(`[data-focus="slot:${stage}:${index}"]`);
const count = () => $('.endgame-counts').textContent;
const plan = (uid = UID) => loadPlan(uid, 1);

/** Kafka into the team and picked up. */
function holdKafka(): void {
  rosterTile('Kafka').click();
  teamTile('Kafka').click();
}

function drag(source: HTMLElement, target: HTMLElement): void {
  const data = new Map<string, string>();
  const dataTransfer = {
    setData: (type: string, value: string) => data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    get types() {
      return [...data.keys()];
    },
  };
  for (const [node, type] of [[source, 'dragstart'], [target, 'dragover'], [target, 'drop']] as const) {
    node.dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { dataTransfer }));
  }
}

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  state = createEndgameState();
  period = { number: 1, record: PERIOD_RECORDS[0], status: 'running' };
  // Kafka and Sushang (The Hunt, banned)
  saveRoster(UID, [character(1005), character(1206)]);
});

describe('picking the Challenge team', () => {
  it('adds from the Roster, saves as it goes and removes again', () => {
    mount();
    expect(count()).toBe('Challenge team 0/24 · Slots 0/48 · No Conflicts');
    rosterTile('Kafka').click();
    expect(rosterTile('Kafka').getAttribute('aria-pressed')).toBe('true');
    expect(plan().team).toEqual(['1005']);
    expect($$('.endgame-team .endgame-empty')).toHaveLength(23);

    rosterTile('Kafka').click();
    expect(plan().team).toEqual([]);
    expect(teamTile('Kafka')).toBeUndefined();
  });

  it('warns on a banned or unowned character without blocking it', () => {
    mount();
    rosterTile('Sushang').click();
    rosterTile('Welt').click();
    expect(plan().team).toEqual(['1206', '1004']);
    expect(teamTile('Sushang').textContent).toContain('The Hunt is banned');
    expect(teamTile('Welt').getAttribute('aria-label')).toContain('Conflict: Not owned, on trial or borrowed');
    // Sushang: banned. Welt: banned and unowned.
    expect(count()).toBe('Challenge team 2/24 · Slots 0/48 · ⚠ 3 Conflicts');
  });
});

describe('stage assignment', () => {
  it('places a picked-up character by buttons, with uses as pips', () => {
    mount();
    holdKafka();
    expect($('.endgame-holding').textContent).toContain('Placing Kafka');
    slot('1', 0).click();
    slot('2', 0).click();
    expect(teamTile('Kafka').querySelector('.endgame-pips')!.textContent).toBe('●●');
    expect(count()).toBe('Challenge team 1/24 · Slots 2/48 · No Conflicts');
    slot('3', 0).click();
    expect(teamTile('Kafka').querySelector('.endgame-pips')!.textContent).toBe('3/2');
    expect(slot('3', 0).getAttribute('aria-label')).toContain('Conflict: Used 3 times (limit 2)');
  });

  it('clears a filled slot when nobody is picked up', () => {
    mount();
    holdKafka();
    slot('1', 0).click();
    teamTile('Kafka').click(); // put down
    slot('1', 0).click();
    expect(count()).toBe('Challenge team 1/24 · Slots 0/48 · No Conflicts');
  });

  it('cancels a pick-up with Escape', () => {
    mount();
    holdKafka();
    teamTile('Kafka').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect($('.endgame-holding')).toBeNull();
    slot('1', 0).click();
    expect(plan().stages).toEqual({});
  });

  it('removes the picked-up character from the team and every stage', () => {
    mount();
    holdKafka();
    slot('1', 0).click();
    $('.endgame-remove').click();
    expect(plan().team).toEqual([]);
    expect(count()).toBe('Challenge team 0/24 · Slots 0/48 · No Conflicts');
  });

  it('keeps separate 7A and 7B teams, and saves the chosen side', () => {
    mount();
    holdKafka();
    slot('7A', 0).click();
    $('input[name="endgame-side-7"][value="7B"]').click();
    expect(count()).toContain('Slots 0/48');
    slot('7B', 1).click();
    expect(plan().sides).toEqual({ '7': '7B' });
    $('input[name="endgame-side-7"][value="7A"]').click();
    expect(slot('7A', 0).getAttribute('aria-label')).toContain('Kafka');
    expect(plan().stages['7B'][1]).toBe('1005');
  });

  it('places by dragging from the Roster, and swaps between slots', () => {
    mount();
    drag(rosterTile('Kafka'), slot('1', 0));
    drag(rosterTile('Welt'), slot('1', 1));
    expect(plan().team).toEqual(['1005', '1004']);
    drag(slot('1', 0), slot('1', 1));
    expect(plan().stages['1']).toEqual(['1004', '1005', null, null]);
    drag(slot('1', 0), slot('2', 0));
    expect(plan().stages['1'][0]).toBeNull();
    expect(plan().stages['2'][0]).toBe('1004');
  });

  it('adds to the team by dragging onto it', () => {
    mount();
    drag(rosterTile('Kafka'), $('.endgame-team'));
    expect(plan().team).toEqual(['1005']);
  });

  it('keeps the keyboard on the control just used', () => {
    mount();
    rosterTile('Kafka').focus();
    rosterTile('Kafka').click();
    expect(document.activeElement).toBe(rosterTile('Kafka'));
    teamTile('Kafka').focus();
    teamTile('Kafka').click();
    expect(document.activeElement).toBe(teamTile('Kafka'));
    slot('1', 0).focus();
    slot('1', 0).click();
    expect(document.activeElement).toBe(slot('1', 0));
    $('.endgame-remove').focus();
    $('.endgame-remove').click();
    expect(document.activeElement).toBe(rosterTile('Kafka'));
  });
});

describe('Plans', () => {
  it('keeps one per account and period', () => {
    saveRoster(OTHER, []);
    ensureAccount('hsr', UID);
    mount();
    rosterTile('Kafka').click();
    ensureAccount('hsr', OTHER);
    mount();
    expect(count()).toContain('Challenge team 0/24');
    ensureAccount('hsr', UID);
    mount();
    expect(count()).toContain('Challenge team 1/24');
    period = { number: 2, record: null, status: 'running' };
    mount();
    expect(count()).toContain('Challenge team 0/24');
  });

  it('goes with its account', () => {
    mount();
    rosterTile('Kafka').click();
    deleteAccount('hsr', UID);
    expect(plan().team).toEqual([]);
  });

  it('says so in the account removal warning', () => {
    mount();
    rosterTile('Kafka').click();
    $$('button').find((b) => b.textContent === 'Remove')!.click();
    expect($('.uid-dialog-warning').textContent).toContain('deletes the Roster and Plans for');
  });

  it('says when the browser cannot save, and keeps the change on screen', () => {
    mount();
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    rosterTile('Kafka').click();
    expect($('.endgame-unsaved').textContent).toBe("This browser couldn't save your Plan.");
    expect(teamTile('Kafka')).toBeDefined();
    setItem.mockRestore();
    rosterTile('Welt').click();
    expect($('.endgame-unsaved')).toBeNull();
    expect(plan().team).toEqual(['1005', '1004']);
  });
});

describe('review fixes', () => {
  it('shows uses and Conflicts on Roster tiles too', () => {
    mount();
    rosterTile('Sushang').click();
    teamTile('Sushang').click();
    slot('1', 0).click();
    expect(rosterTile('Sushang').querySelector('.endgame-pips')!.textContent).toBe('●○');
    expect(rosterTile('Sushang').getAttribute('aria-label')).toContain('Conflict: The Hunt is banned');
  });

  it('leaves the Plan alone at a Difficulty with no information', () => {
    mount();
    $('input[name="endgame-difficulty"][value="2"]').click();
    expect($('.endgame-roster button.endgame-tile')).toBeNull();
    $('input[name="endgame-difficulty"][value="4"]').click();
    rosterTile('Kafka').click();
    expect(plan().team).toEqual(['1005']);
  });

  it('does not carry a pick-up to another account or back after removal', () => {
    saveRoster(OTHER, []);
    ensureAccount('hsr', OTHER);
    mount();
    rosterTile('Kafka').click();
    ensureAccount('hsr', UID);
    mount();
    holdKafka();
    ensureAccount('hsr', OTHER);
    mount();
    expect($('.endgame-holding')).toBeNull();
    ensureAccount('hsr', UID);
    mount();
    teamTile('Kafka').click();
    rosterTile('Kafka').click();
    rosterTile('Kafka').click();
    expect($('.endgame-holding')).toBeNull();
  });

  it('keeps each account\'s unsaved Plan', () => {
    saveRoster(OTHER, []);
    ensureAccount('hsr', UID);
    mount();
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    rosterTile('Kafka').click();
    setItem.mockRestore();
    ensureAccount('hsr', OTHER);
    mount();
    rosterTile('Welt').click();
    ensureAccount('hsr', UID);
    mount();
    expect(teamTile('Kafka')).toBeDefined();
    expect($('.endgame-unsaved')).not.toBeNull();
  });

  it('opens a damaged stored Plan instead of a blank tab', () => {
    localStorage.setItem(
      `gachagremlin:plans:hsr:${UID}`,
      JSON.stringify({ 1: { period: 1, team: ['1005', 7], stages: { '1': 'x', '2': ['1005'] } } }),
    );
    mount();
    expect(count()).toContain('Challenge team 1/24 · Slots 1/48');
    expect(slot('1', 3)).not.toBeNull();
    expect(slot('2', 3)).not.toBeNull();
  });

  it('does not re-save when nothing changes', () => {
    mount();
    holdKafka();
    slot('1', 0).click();
    const setItem = vi.spyOn(localStorage, 'setItem');
    drag(slot('1', 0), slot('1', 0));
    drag(slot('1', 0), $('.endgame-team'));
    drag(rosterTile('Kafka'), slot('1', 0));
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });
});

describe('narrow screens', () => {
  it('switches panes with the bottom tabs', () => {
    mount();
    const tab = (label: string) => $$('.endgame-tabs button').find((b) => b.textContent!.startsWith(label))!;
    expect($('.endgame-edit').dataset.pane).toBe('roster');
    tab('Stages').click();
    expect($('.endgame-edit').dataset.pane).toBe('stages');
    expect(tab('Stages').getAttribute('aria-pressed')).toBe('true');
  });
});
