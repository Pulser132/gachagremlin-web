// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exportAll } from '../src/data/backup.ts';
import { PERIOD_RECORDS, type PeriodRecord, type ShownPeriod } from '../src/data/endgame/periods.ts';
import { emptyPlan, type Plan } from '../src/data/endgame/plan.ts';
import { loadPlan, savePlan } from '../src/data/endgame/planStore.ts';
import type { RosterCharacter } from '../src/data/endgame/rosterImport.ts';
import { saveRoster, setMark } from '../src/data/endgame/rosterStore.ts';
import { loadShared, saveShared, sharedOwner } from '../src/data/endgame/sharedStore.ts';
import { parseRosterText, planText, rosterText } from '../src/data/endgame/sharing.ts';
import { ensureAccount, listAccounts } from '../src/data/wishes/store.ts';
import { createEndgameState, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';

const UID = '600000001';
const character = (id: number, extra: Partial<RosterCharacter> = {}): RosterCharacter => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 4, lightCone: null, ...extra,
});
const one = PERIOD_RECORDS[0];
const two: PeriodRecord = { number: 2, bannedElements: [] };

let state: EndgameState;
let current: ShownPeriod;
let records: PeriodRecord[];

function mount(): void {
  document.body.replaceChildren(renderEndgameView(current, 'America', state, mount, records));
}

const $ = <E extends Element = HTMLElement>(selector: string) => document.querySelector<E & HTMLElement>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const text = (selector: string) => $(selector)?.textContent ?? '';
const picker = () => $<HTMLSelectElement>('select[aria-label="Plan"]');
const options = () => [...picker().options].map((o) => o.textContent);
const press = (label: string, within = 'body') => {
  const found = $$(`${within} button`).find((b) => b.textContent === label);
  if (!found) throw new Error(`no "${label}" button in ${within}`);
  found.click();
};
const rosterTile = (name: string) =>
  $$('.endgame-roster .endgame-tile').find((t) => t.getAttribute('aria-label')!.startsWith(`${name},`))!;

function pick(label: string): void {
  picker().value = [...picker().options].find((o) => o.textContent === label)!.value;
  picker().dispatchEvent(new Event('change'));
}

function type(selector: string, value: string): void {
  const input = $<HTMLTextAreaElement>(selector);
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function pasteRoster(name: string, characters: RosterCharacter[]): void {
  type('dialog input', name);
  type('dialog textarea', rosterText(characters, {}));
  press('Add roster', 'dialog');
}

// Kafka and Himeko
const friends = [character(1005), character(1003)];

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  state = createEndgameState();
  records = [one];
  current = { number: 1, record: one, status: 'running' };
});

describe('pasting a roster', () => {
  it('works from the no-account panel, and plans for it with no UID', () => {
    mount();
    press('Paste a roster', '.endgame-start');
    pasteRoster('Sam', friends);
    expect($('dialog')).toBeNull();
    expect(picker().selectedOptions[0].textContent).toBe('Sam · Period 1');
    expect(text('.endgame-account-line')).toBe('Shared roster: Sam · 2 characters');
    rosterTile('Kafka').click();
    expect(loadPlan(sharedOwner(loadShared()[0].id), 1).team).toEqual(['1005']);
    expect(listAccounts('hsr')).toEqual([]);
  });

  it('is kept off the account, and out of the backup', () => {
    ensureAccount('hsr', UID);
    saveShared('Sam', friends);
    savePlan(sharedOwner(loadShared()[0].id), { ...emptyPlan(1), team: ['1005'] });
    const backup = JSON.stringify(exportAll());
    expect(backup).not.toContain('Sam');
    expect(backup).not.toContain('1005');
  });

  it('is offered in the Plan picker, with the same periods for each', () => {
    ensureAccount('hsr', UID);
    records = [one, two];
    saveShared('Sam', friends);
    mount();
    expect(options()).toEqual([
      'Period 1', 'Period 2 (next)', 'Sam · Period 1', 'Sam · Period 2 (next)', 'Paste a roster…',
    ]);
    expect(picker().selectedOptions[0].textContent).toBe('Period 1');
    pick('Paste a roster…');
    expect($('dialog')).not.toBeNull();
    expect(picker().selectedOptions[0].textContent).toBe('Period 1');
  });

  it('says why a bad paste was refused, and keeps nothing', () => {
    mount();
    press('Paste a roster', '.endgame-start');
    type('dialog input', 'Sam');
    type('dialog textarea', 'hello');
    press('Add roster', 'dialog');
    expect(text('dialog [role="alert"]')).toContain("isn't a Roster");
    expect(loadShared()).toEqual([]);
  });

  it('asks before replacing a name it has, and keeps the Plans', () => {
    saveShared('Sam', friends);
    const { id } = loadShared()[0];
    savePlan(sharedOwner(id), { ...emptyPlan(1), team: ['1005'] });
    mount();
    press('Paste a roster', '.endgame-start');
    pasteRoster('sam', [character(1003)]);
    expect(text('dialog [role="status"]')).toContain('already kept');
    expect(loadShared()[0].characters).toHaveLength(2);
    press('Replace', 'dialog');
    expect(loadShared()).toEqual([{ id, name: 'sam', characters: [character(1003)] }]);
    expect(loadPlan(sharedOwner(id), 1).team).toEqual(['1005']);
  });
});

describe('a Custom plan', () => {
  beforeEach(() => {
    ensureAccount('hsr', UID);
    saveShared('Sam', friends);
    mount();
    pick('Sam · Period 1');
  });

  it("offers no Hand marks, and no Import or Clear, on the other player's Roster", () => {
    rosterTile('Acheron').click();
    $('.endgame-team .endgame-tile').click();
    expect($('.endgame-holding [data-focus="mark"]')).toBeNull();
    expect($$('.endgame-roster button').map((b) => b.textContent)).not.toContain('Import');
    expect($('.uid-select')).toBeNull();
  });

  it('is copied as text', () => {
    rosterTile('Kafka').click();
    press('Copy plan');
    expect(JSON.parse($<HTMLTextAreaElement>('dialog textarea').value).plan.team).toEqual(['1005']);
  });

  it('can be renamed, and removed with its Plans', () => {
    rosterTile('Kafka').click();
    const { id } = loadShared()[0];
    press('Rename', '.endgame-account');
    type('dialog input', 'Alex');
    press('Save', 'dialog');
    expect(text('.endgame-account-line')).toContain('Alex');
    press('Remove', '.endgame-account');
    press('Remove roster', 'dialog');
    expect(loadShared()).toEqual([]);
    expect(loadPlan(sharedOwner(id), 1).team).toEqual([]);
    expect(text('.endgame-account-line')).toContain(`UID ${UID}`);
  });

  it('shows Unused Light Cones from the Shared roster', () => {
    const cone = { id: 20000, level: 60, superimposition: 5, name: 'Arrows', rarity: 3 };
    // Sushang is The Hunt, which period one bans; Welt is Hand-marked and Imaginary.
    saveShared('Sam', [character(1206, { lightCone: cone }), character(1004, { level: 0, buildUnknown: true })]);
    mount();
    const lines = $$('.endgame-cones li, .endgame-cones p').map((n) => n.textContent);
    expect(lines).toContain('Arrows · 3★ · S5 · Lv. 60 · on Sushang');
    expect(lines).toContain('Light Cones unknown for: Welt');
  });

  it('is on the Board too', () => {
    press('Board');
    expect(text('.endgame-account')).toContain('Shared roster: Sam');
    expect($$('.endgame-planbar button').map((b) => b.textContent)).toContain('Copy plan');
  });
});

describe('copying a Roster', () => {
  it('gives text with every owned character, Hand marks included', () => {
    saveRoster(UID, friends);
    setMark(UID, '1004', true);
    mount();
    press('Copy roster');
    const parsed = parseRosterText($<HTMLTextAreaElement>('dialog textarea').value);
    expect(parsed.ok && parsed.value.map((c) => c.id)).toEqual([1005, 1003, 1004]);
    expect($<HTMLTextAreaElement>('dialog textarea').value).not.toContain(UID);
  });
});

describe("pasting a Plan into the account", () => {
  const plan: Plan = {
    ...emptyPlan(1),
    team: ['1005', '1309'],
    stages: { '1': ['1005', null, null, null] },
  };

  function paste(value: Plan): void {
    press('Paste a plan');
    type('dialog textarea', planText(value));
    press('Check plan', 'dialog');
  }

  beforeEach(() => {
    saveRoster(UID, [character(1003)]);
    mount();
  });

  it('previews the period and teams, naming the account, and stores on confirmation', () => {
    paste(plan);
    expect(text('dialog')).toContain('Period 1');
    expect(text('dialog')).toContain('Challenge team: Kafka, Robin');
    expect(text('dialog')).toContain('Stage 1: Kafka');
    expect(text('dialog')).toContain(`UID ${UID}`);
    expect(text('dialog')).not.toContain('replaces');
    expect($('dialog .uid-dialog-warning')).toBeNull();
    expect(loadPlan(UID, 1).team).toEqual([]);
    press('Save Plan', 'dialog');
    expect(loadPlan(UID, 1).team).toEqual(['1005', '1309']);
    // Kafka is not owned; Robin is on trial.
    expect(text('.endgame-counts')).toContain('1 Conflict');
  });

  it('says when a Plan will be replaced', () => {
    savePlan(UID, { ...emptyPlan(1), team: ['1003'] });
    mount();
    paste(plan);
    expect(text('dialog .uid-dialog-warning')).toContain('This replaces the Plan');
  });

  it('shows the period it was saved for', () => {
    records = [one, two];
    mount();
    paste({ ...plan, period: 2 });
    press('Save Plan', 'dialog');
    expect(picker().selectedOptions[0].textContent).toBe('Period 2 (next)');
  });

  it('refuses an ended period', () => {
    current = { number: 2, record: null, status: 'running' };
    mount();
    paste(plan);
    expect(text('dialog [role="alert"]')).toContain('has ended');
    expect($$('dialog button').map((b) => b.textContent)).not.toContain('Save Plan');
  });
});

/** As when storage is full: reads work, writes don't. */
function refuseWrites(): void {
  const real = localStorage;
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => real.getItem(key),
    removeItem: (key: string) => real.removeItem(key),
    setItem: () => {
      throw new Error('full');
    },
  });
}

describe('a pasted Plan the browser cannot store', () => {
  const paste = (team: string[]) => {
    press('Paste a plan');
    type('dialog textarea', planText({ ...emptyPlan(1), team }));
    press('Check plan', 'dialog');
  };
  beforeEach(() => {
    saveRoster(UID, friends);
    mount();
    refuseWrites();
  });

  it('still counts as a Plan that would be replaced', () => {
    paste(['1005']);
    press('Save Plan', 'dialog');
    paste(['1003']);
    expect(text('dialog')).toContain('This replaces the Plan');
  });

  it('drops an Undo from before it', () => {
    rosterTile('Kafka').click();
    rosterTile('Kafka').click();
    expect($('.endgame-undo')).not.toBeNull();
    paste(['1003']);
    press('Save Plan', 'dialog');
    expect($('.endgame-undo')).toBeNull();
  });
});

describe('removing a Shared roster', () => {
  beforeEach(() => {
    records = [one, two];
    saveShared('Sam', friends);
    mount();
    pick('Sam · Period 2 (next)');
  });

  it('goes back to the current period', () => {
    press('Remove', '.endgame-account');
    press('Remove roster', 'dialog');
    expect(picker().selectedOptions[0].textContent).toBe('Period 1');
  });

  it('says when the browser could not remove it', () => {
    refuseWrites();
    press('Remove', '.endgame-account');
    press('Remove roster', 'dialog');
    expect(text('dialog [role="alert"]')).toContain("couldn't remove");
    expect(loadShared()).toHaveLength(1);
  });
});
