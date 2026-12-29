// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { PERIOD_RECORDS, type ShownPeriod } from '../src/data/endgame/periods.ts';
import { loadPlan } from '../src/data/endgame/planStore.ts';
import { loadMarks, saveRoster } from '../src/data/endgame/rosterStore.ts';
import { deleteAccount } from '../src/data/wishes/store.ts';
import { createEndgameState, redrawKeepingFocus, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';

const UID = '600000001';
const character = (id: number) => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 4, lightCone: null,
});

let state: EndgameState;
let period: ShownPeriod;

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
const option = (label: string) => $$('.endgame-holding button').find((b) => b.textContent === label)!;
const plan = () => loadPlan(UID, 1);

/** Into the team and picked up. */
function hold(name: string): void {
  rosterTile(name).click();
  teamTile(name).click();
}

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  state = createEndgameState();
  period = { number: 1, record: PERIOD_RECORDS[0], status: 'running' };
  saveRoster(UID, [character(1005)]); // Kafka
});

describe('marking ownership by hand', () => {
  it('marks and unmarks a picked-up character', () => {
    mount();
    hold('Seele');
    option('Mark as owned').focus();
    option('Mark as owned').click();
    expect(rosterTile('Seele').classList.contains('faded')).toBe(false);
    expect(loadMarks(UID)['1102'].owned).toBe(true);
    expect($('.endgame-account-line').textContent).toBe(`UID ${UID} · 2 characters`);
    expect(document.activeElement).toBe(option('Remove Hand mark'));
    option('Remove Hand mark').click();
    expect(rosterTile('Seele').classList.contains('faded')).toBe(true);
  });

  it('cannot unmark an imported character', () => {
    mount();
    hold('Kafka');
    expect(option('Mark as owned')).toBeUndefined();
    expect(option('Remove Hand mark')).toBeUndefined();
  });

  it('is cleared with the Roster, leaving Conflicts', () => {
    mount();
    hold('Seele');
    option('Mark as owned').click();
    $$('.endgame-account button').find((b) => b.textContent === 'Clear')!.click();
    $$('button').find((b) => b.textContent === 'Clear Roster')!.click();
    expect(loadMarks(UID)['1102'].owned).toBe(false);
    expect(teamTile('Seele').textContent).toContain('Not owned');
  });

  it('can be cleared when there is no import', () => {
    localStorage.clear();
    saveRoster(UID, []);
    localStorage.removeItem(`gachagremlin:roster:hsr:${UID}`);
    mount();
    const clear = () => $$('.endgame-account button').find((b) => b.textContent === 'Clear') as HTMLButtonElement;
    expect(clear().disabled).toBe(true);
    hold('Seele');
    option('Mark as owned').click();
    expect($('.endgame-account-line').textContent).toBe(`UID ${UID} · 1 character marked by hand`);
    expect(clear().disabled).toBe(false);
  });
});

describe('choosing a copy', () => {
  it('offers the own and trial copies, and borrowing', () => {
    saveRoster(UID, [character(1408)]); // Phainon
    mount();
    hold('Phainon');
    expect(option('Your copy').getAttribute('aria-pressed')).toBe('true');
    option('Trial copy').click();
    expect(plan().copies).toEqual({ '1408': 'trial' });
    expect(teamTile('Phainon').textContent).toContain('Trial copy');
    option('Borrow from a friend').click();
    expect(teamTile('Phainon').getAttribute('aria-label')).toContain('borrowed');
    option('Your copy').click();
    expect(plan().copies).toEqual({ '1408': 'own' });
  });

  it('borrows an unowned character, and gives them back', () => {
    mount();
    hold('Seele');
    expect(option('Your copy')).toBeUndefined();
    expect(option('Trial copy')).toBeUndefined();
    option('Borrow from a friend').click();
    expect(plan().copies).toEqual({ '1102': 'borrowed' });
    slot('1', 0).click();
    expect(slot('1', 0).textContent).toContain('Borrowed');
    option('Borrow from a friend').click();
    expect(plan().copies).toEqual({});
  });
});

describe('choosing a Path', () => {
  it('changes the Path, its ban and the saved Plan', () => {
    mount();
    hold('March 7th');
    expect(plan().paths).toEqual({ march7th: 'Preservation' });
    expect(option('Preservation').getAttribute('aria-pressed')).toBe('true');
    option('The Hunt').focus();
    option('The Hunt').click();
    expect(plan().paths).toEqual({ march7th: 'The Hunt' });
    expect(teamTile('March 7th').textContent).toContain('The Hunt is banned (assumed rule)');
    expect(document.activeElement).toBe(option('The Hunt'));
  });

  it('keeps the Path through a later import', () => {
    mount();
    rosterTile('Trailblazer').click();
    saveRoster(UID, [character(8004)]); // Preservation
    mount();
    expect(teamTile('Trailblazer').getAttribute('aria-label')).toContain('Destruction');
  });

  it('is saved for a Plan made before Paths were kept, without counting as an edit', () => {
    localStorage.setItem(
      `gachagremlin:plans:hsr:${UID}`,
      JSON.stringify({ 1: { period: 1, editedAt: 7, team: ['march7th'] } }),
    );
    mount();
    expect(plan()).toMatchObject({ editedAt: 7, paths: { march7th: 'Preservation' } });
  });

  it('is offered for them only', () => {
    mount();
    hold('Kafka');
    expect($('.endgame-paths')).toBeNull();
  });
});

describe('removal and Undo', () => {
  const status = () => $('.endgame-undo [role="status"]')?.textContent;
  const undo = () => $('.endgame-undo button');

  it('names the stages and puts everything back', () => {
    mount();
    hold('Kafka');
    option('Borrow from a friend').click();
    slot('1', 0).click();
    slot('7A', 2).click();
    const before = plan();
    option('Remove from Challenge team').click();
    expect(status()).toBe('Removed Kafka from the Challenge team and stages 1, 7A.');
    expect(plan().team).toEqual([]);
    undo().focus();
    undo().click();
    expect({ ...plan(), editedAt: 0 }).toEqual({ ...before, editedAt: 0 });
    expect($('.endgame-undo')).toBeNull();
    expect(document.activeElement).toBe(teamTile('Kafka'));
  });

  it('is offered when a Roster tile removes too', () => {
    mount();
    rosterTile('Kafka').click();
    rosterTile('Kafka').click();
    expect(status()).toBe('Removed Kafka from the Challenge team.');
  });

  it('goes once the Plan changes again', () => {
    mount();
    rosterTile('Kafka').click();
    rosterTile('Kafka').click();
    rosterTile('Welt').click();
    expect($('.endgame-undo')).toBeNull();
  });

  it('is gone when a deleted account is added again', () => {
    mount();
    rosterTile('Kafka').click();
    rosterTile('Kafka').click();
    deleteAccount('hsr', UID);
    mount();
    saveRoster(UID, [character(1005)]);
    mount();
    expect($('.endgame-undo')).toBeNull();
  });

  it('does not follow to another period', () => {
    mount();
    rosterTile('Kafka').click();
    rosterTile('Kafka').click();
    period = { number: 2, record: null, status: 'running' };
    mount();
    expect($('.endgame-undo')).toBeNull();
  });
});
