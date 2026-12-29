// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PERIOD_RECORDS } from '../src/data/endgame/periods.ts';
import { loadRoster } from '../src/data/endgame/rosterStore.ts';
import { getActiveUid, listAccounts, setNickname } from '../src/data/wishes/store.ts';
import { createEndgameState, redrawKeepingFocus, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';
import { renderWishesView } from '../src/ui/wishesView.ts';
import { rawCharacter, rawResponse } from './rosterFixtures.ts';

const UID = '600000001';
const PASTE = rawResponse([rawCharacter(), rawCharacter({ id: 1102, name: 'Seele', base_type: 2 })]);

let state: EndgameState;

/** Renders the tab, and again after each change, as the app does. */
function mount(): void {
  const period = { number: 1, record: PERIOD_RECORDS[0], status: 'upcoming' as const };
  redrawKeepingFocus(document.body, () =>
    document.body.replaceChildren(renderEndgameView(period, 'America', state, mount)),
  );
}

const $ = <E extends Element = HTMLElement>(selector: string) => document.querySelector<E & HTMLElement>(selector)!;
const button = (label: string, root: ParentNode = document) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === label)!;
const tiles = () => [...document.querySelectorAll('.endgame-tile')];
const tile = (name: string) => tiles().find((t) => t.getAttribute('aria-label')!.startsWith(`${name},`))!;
const dialog = () => $<HTMLDialogElement>('.roster-dialog');

function type(input: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function pick(select: HTMLSelectElement, value: string): void {
  select.value = value;
  select.dispatchEvent(new Event('change'));
}

function importRoster(uid: string, text = PASTE): void {
  button('Import a roster')?.click();
  if (!dialog()) button('Import').click();
  type($<HTMLInputElement>('.roster-dialog input'), uid);
  type($<HTMLTextAreaElement>('.roster-dialog textarea'), text);
  button('Import', dialog()).click();
  button('Confirm', dialog()).click();
}

beforeEach(() => {
  localStorage.clear();
  document.body.replaceChildren();
  state = createEndgameState();
});

describe('Endgame with no account', () => {
  it('shows every character faded and a start panel in place of the stages', () => {
    mount();
    expect(tiles().length).toBeGreaterThan(90);
    expect(tiles().every((t) => t.classList.contains('faded'))).toBe(true);
    expect($('.endgame-start')).not.toBeNull();
    expect($('.endgame-stages')).toBeNull();
    expect($('.endgame-account')).toBeNull();
  });

  it('starts from a typed UID, with no Roster', () => {
    mount();
    type($<HTMLInputElement>('.endgame-start input'), ` ${UID} `);
    button('Use this UID').click();
    expect(getActiveUid('hsr')).toBe(UID);
    expect($('.endgame-account-line').textContent).toBe(`UID ${UID} · no roster imported`);
    expect(button('Clear').disabled).toBe(true);
    expect($('.endgame-stages')).not.toBeNull();
  });

  it('refuses something that is not a UID', () => {
    mount();
    type($<HTMLInputElement>('.endgame-start input'), '12ab');
    button('Use this UID').click();
    expect($('.endgame-start [role="alert"]').textContent).toMatch(/UID/);
    expect(listAccounts('hsr')).toEqual([]);
  });
});

describe('Endgame redraws', () => {
  it('keeps the start panel on a Difficulty with no information', () => {
    mount();
    $<HTMLInputElement>('input[name="endgame-difficulty"][value="2"]').click();
    expect($('.endgame-start').hidden).toBe(false);
  });

  it('keeps the keyboard on the control it was using', () => {
    mount();
    importRoster(UID);
    button('Import').focus();
    mount();
    expect(document.activeElement).toBe(button('Import'));
    $('select[aria-label="Element"]').focus();
    mount();
    expect(document.activeElement).toBe($('select[aria-label="Element"]'));
  });

  it('moves the keyboard to the account when its control is gone', () => {
    mount();
    type($<HTMLInputElement>('.endgame-start input'), UID);
    button('Use this UID').focus();
    button('Use this UID').click();
    expect(document.activeElement).toBe($('.endgame-account .uid-select'));
  });
});

describe('Roster import', () => {
  it('confirms a summary before changing anything', () => {
    mount();
    button('Import a roster').click();
    type($<HTMLInputElement>('.roster-dialog input'), UID);
    type($<HTMLTextAreaElement>('.roster-dialog textarea'), PASTE);
    button('Import', dialog()).click();
    expect($('.roster-dialog [role="status"]').textContent).toBe(`2 characters for UID ${UID}.`);
    expect(loadRoster(UID)).toBeNull();

    button('Confirm', dialog()).click();
    expect(dialog()).toBeNull();
    expect($('.endgame-account-line').textContent).toBe(`UID ${UID} · 2 characters`);
    expect(tile('Kafka').classList.contains('faded')).toBe(false);
  });

  it('asks again when the paste changes after the summary', () => {
    mount();
    button('Import a roster').click();
    type($<HTMLInputElement>('.roster-dialog input'), UID);
    type($<HTMLTextAreaElement>('.roster-dialog textarea'), PASTE);
    button('Import', dialog()).click();
    type($<HTMLTextAreaElement>('.roster-dialog textarea'), rawResponse());
    expect(button('Confirm', dialog())).toBeUndefined();
    button('Import', dialog()).click();
    expect($('.roster-dialog [role="status"]').textContent).toBe(`1 character for UID ${UID}.`);
  });

  it('says why a bad paste is refused and changes nothing', () => {
    mount();
    importRoster(UID);
    button('Import').click();
    type($<HTMLTextAreaElement>('.roster-dialog textarea'), '{"retcode":0,"data":{');
    button('Import', dialog()).click();
    expect($('.roster-dialog [role="alert"]').textContent).toMatch(/incomplete/i);
    expect(button('Confirm', dialog())).toBeUndefined();
    expect(loadRoster(UID)?.characters).toHaveLength(2);
  });

  it('says so when the browser cannot store the Roster', () => {
    mount();
    button('Import a roster').click();
    type($<HTMLInputElement>('.roster-dialog input'), UID);
    type($<HTMLTextAreaElement>('.roster-dialog textarea'), PASTE);
    button('Import', dialog()).click();
    const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    button('Confirm', dialog()).click();
    setItem.mockRestore();
    expect($('.roster-dialog [role="alert"]').textContent).toMatch(/couldn't be saved/);
  });

  it('preselects the UID being viewed, and has no file upload', () => {
    mount();
    importRoster(UID);
    button('Import').click();
    expect($<HTMLInputElement>('.roster-dialog input').value).toBe(UID);
    expect($('.roster-dialog input[type="file"]')).toBeNull();
    expect($('.roster-dialog').textContent).toContain('HoYoLAB');
  });

  it('needs a UID', () => {
    mount();
    button('Import a roster').click();
    type($<HTMLTextAreaElement>('.roster-dialog textarea'), PASTE);
    button('Import', dialog()).click();
    expect($('.roster-dialog [role="alert"]').textContent).toMatch(/UID/);
  });
});

describe('Roster pane', () => {
  it('labels each tile with its name, Path, element, ban, ownership and roles', () => {
    mount();
    importRoster(UID);
    expect(tile('Kafka').getAttribute('aria-label')).toBe('Kafka, Nihility, Lightning, owned');
    expect(tile('Seele').getAttribute('aria-label')).toBe('Seele, The Hunt, Quantum, banned, owned');
    expect(tile('Lingsha').getAttribute('aria-label')).toBe(
      'Lingsha, Abundance, Fire, not owned, trial character, Fortune Sailmate',
    );
  });

  it('greys and labels the banned, and badges the roles', () => {
    mount();
    expect(tile('Seele').classList.contains('banned')).toBe(true);
    expect(tile('Seele').querySelector('.endgame-ban')!.textContent).toBe('Banned');
    expect([...tile('Lingsha').querySelectorAll('.endgame-badge')].map((b) => b.getAttribute('title'))).toEqual([
      'Trial character',
      'Fortune Sailmate',
    ]);
    expect(tile('Boothill').querySelector('.endgame-badge')!.getAttribute('title')).toBe('Fairwind Sailmate');
    expect(tile('Boothill').classList.contains('banned')).toBe(false);
  });

  it('filters by name, Path, element and ownership, and keeps the choice across redraws', () => {
    mount();
    importRoster(UID);
    button('Owned').click();
    expect(tiles()).toHaveLength(2);
    expect(button('Owned').getAttribute('aria-pressed')).toBe('true');

    pick($<HTMLSelectElement>('select[aria-label="Path"]'), 'Nihility');
    expect(tiles()).toHaveLength(1);
    mount();
    expect(tiles()).toHaveLength(1);
    expect($<HTMLSelectElement>('select[aria-label="Path"]').value).toBe('Nihility');

    pick($<HTMLSelectElement>('select[aria-label="Element"]'), 'Ice');
    expect(tiles()).toHaveLength(0);
    expect($('.endgame-roster-none').hidden).toBe(false);
  });

  it('searches by name without losing focus', () => {
    mount();
    const search = $<HTMLInputElement>('input[aria-label="Search by name"]');
    search.focus();
    type(search, 'kafka');
    expect(tiles()).toHaveLength(1);
    expect(document.activeElement).toBe(search);
  });

  it('keeps the Roster when a Difficulty has no information', () => {
    mount();
    importRoster(UID);
    $<HTMLInputElement>('input[name="endgame-difficulty"][value="2"]').click();
    expect($('.endgame-roster').hidden).toBe(false);
    expect($('.endgame-stages').hidden).toBe(true);
  });

  it('switches between accounts, by nickname', () => {
    mount();
    importRoster(UID);
    importRoster('600000002', rawResponse());
    setNickname('hsr', UID, 'Main');
    mount();
    pick($<HTMLSelectElement>('.uid-select'), UID);
    expect($('.endgame-account-line').textContent).toBe(`UID ${UID} · 2 characters`);
    expect($('.uid-select').textContent).toContain(`Main · ${UID}`);
  });

  it('clears the Roster after a confirmation and keeps the account', () => {
    mount();
    importRoster(UID);
    button('Clear').click();
    button('Cancel', $('.uid-dialog')).click();
    expect(loadRoster(UID)).not.toBeNull();

    button('Clear').click();
    button('Clear Roster', $('.uid-dialog')).click();
    expect(loadRoster(UID)).toBeNull();
    expect($('.endgame-account-line').textContent).toBe(`UID ${UID} · no roster imported`);
    expect(listAccounts('hsr')).toHaveLength(1);
  });

  it('says the Roster goes too when the account is deleted', () => {
    mount();
    importRoster(UID);
    button('Remove').click();
    expect($('.uid-dialog-warning').textContent).toContain('deletes the Roster for');
    $<HTMLInputElement>('.uid-dialog input[type="checkbox"]').click();
    button('Delete', $('.uid-dialog')).click();
    expect(loadRoster(UID)).toBeNull();
    expect($('.endgame-start')).not.toBeNull();
  });
});

describe('Warps tab for a roster-only account', () => {
  it('lists the account and shows no pulls', () => {
    mount();
    importRoster(UID);
    const view = renderWishesView('hsr', () => {});
    expect(view.querySelector('.uid-select')!.textContent).toContain(UID);
    expect(view.querySelector('.history-table')).toBeNull();
    expect(view.querySelector('.wishes-meta')).toBeNull();
    expect(view.querySelector('.import-button')!.textContent).toMatch(/^Import /);
  });
});
