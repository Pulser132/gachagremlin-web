/**
 * The Endgame tab's dialogs for passing on a Roster or a Custom plan as text,
 * and for looking after the Shared rosters kept here.
 */
import type { ShownPeriod, PeriodRecord, Stage } from '../data/endgame/periods.ts';
import { chosenSide, slotsOf, stagesByNumber, type Plan } from '../data/endgame/plan.ts';
import { savePlan } from '../data/endgame/planStore.ts';
import type { RosterEntry } from '../data/endgame/roster.ts';
import { findShared, removeShared, renameShared, saveShared, type SharedRoster } from '../data/endgame/sharedStore.ts';
import { parsePlanText, parseRosterText, refusedPeriod } from '../data/endgame/sharing.ts';
import { button, el, openDialog } from './dom.ts';

function pasteBox(label: string): HTMLTextAreaElement {
  const box = el('textarea', 'import-textarea');
  box.rows = 6;
  box.setAttribute('aria-label', label);
  return box;
}

function alertLine(): HTMLElement {
  const line = el('p', 'import-error');
  line.setAttribute('role', 'alert');
  line.hidden = true;
  return line;
}

function showError(line: HTMLElement, message: string): void {
  line.textContent = message;
  line.hidden = false;
}

function actions(dialog: HTMLDialogElement, ...rest: HTMLElement[]): HTMLElement {
  const row = el('div', 'import-actions');
  row.append(button('Cancel', 'import-cancel', () => dialog.close()), ...rest);
  return row;
}

export function openCopyDialog(title: string, text: string): void {
  openDialog('import-dialog', (dialog) => {
    const box = pasteBox(title);
    box.readOnly = true;
    box.value = text;
    box.addEventListener('focus', () => box.select());
    const status = el('p', 'import-status');
    status.setAttribute('role', 'status');
    const copy = button('Copy to clipboard', 'import-confirm', () => {
      const failed = () => {
        box.select();
        status.textContent = "Couldn't copy it. Select the text and copy it yourself.";
      };
      const write = navigator.clipboard?.writeText(text);
      if (!write) return failed();
      write.then(() => (status.textContent = 'Copied.'), failed);
    });
    const row = el('div', 'import-actions');
    row.append(button('Close', 'import-cancel', () => dialog.close()), copy);
    dialog.append(el('h2', '', title), box, status, row);
  });
}

/** `onSaved` hears the id of the Shared roster added or replaced. */
export function openPasteRosterDialog(onSaved: (id: string) => void): void {
  openDialog('import-dialog', (dialog) => {
    const nameLabel = el('label', 'roster-uid', 'Name ');
    const name = el('input', 'uid-nickname-input');
    nameLabel.appendChild(name);
    const box = pasteBox('Pasted roster');
    const error = alertLine();
    const status = el('p', 'import-status');
    status.setAttribute('role', 'status');
    /** The player has been told the name is taken. */
    let replacing = false;

    const add = button('Add roster', 'import-confirm', () => {
      if (!name.value.trim()) return showError(error, 'Give the roster a name.');
      const result = parseRosterText(box.value);
      if (!result.ok) return showError(error, result.error);
      const kept = findShared(name.value);
      if (kept && !replacing) {
        replacing = true;
        error.hidden = true;
        status.textContent = `A Shared roster named ${kept.name} is already kept. Replace its Roster? Its Plans are kept.`;
        add.textContent = 'Replace';
        return;
      }
      const id = saveShared(name.value, result.value);
      if (!id) return showError(error, "The roster couldn't be saved: this browser's storage is full or blocked.");
      dialog.close();
      onSaved(id);
    });
    const reset = () => {
      replacing = false;
      error.hidden = true;
      status.textContent = '';
      add.textContent = 'Add roster';
    };
    name.addEventListener('input', reset);
    box.addEventListener('input', reset);

    dialog.append(
      el('h2', '', 'Paste a roster'),
      el('p', '', 'Paste a roster another player copied from GachaGremlin. It stays on this device.'),
      nameLabel,
      box,
      error,
      status,
      actions(dialog, add),
    );
  });
}

export interface PlanPaste {
  /** The account the Plan goes to, and how to name it. */
  uid: string;
  account: string;
  current: ShownPeriod;
  records: PeriodRecord[];
  /** The account's characters, with the Paths the Plan gives them. */
  entry: (plan: Plan) => (key: string) => RosterEntry;
  /** A period's layout; undefined uses period one's. */
  layout: (period: number) => Stage[] | undefined;
  /** Whether the account has a Plan for the period. */
  hasPlan: (period: number) => boolean;
  onSaved: (plan: Plan, stored: boolean) => void;
}

function planSummary(plan: Plan, { account, entry, layout, hasPlan }: PlanPaste): HTMLElement[] {
  const named = entry(plan);
  const names = (keys: (string | null)[]) =>
    keys.flatMap((key) => (key ? [named(key).name] : [])).join(', ') || 'nobody';
  const stages = el('ul', 'endgame-paste-stages');
  for (const [number, sides] of stagesByNumber(layout(plan.period))) {
    const { id } = chosenSide(plan, number, sides);
    const slots = slotsOf(plan, id);
    if (slots.some(Boolean)) stages.appendChild(el('li', '', `Stage ${id}: ${names(slots)}`));
  }
  const replaces = hasPlan(plan.period)
    ? ` This replaces the Plan that account has for Period ${plan.period}.`
    : '';
  return [
    el('h3', '', `Period ${plan.period}`),
    el('p', '', `Challenge team: ${names(plan.team)}`),
    stages,
    // Styled as a warning only when something would be lost.
    el('p', replaces ? 'uid-dialog-warning' : '', `Save this Plan to ${account}?${replaces}`),
  ];
}

export function openPastePlanDialog(paste: PlanPaste): void {
  openDialog('import-dialog', (dialog) => {
    const box = pasteBox('Pasted plan');
    const error = alertLine();
    const shown = el('div', 'endgame-paste-summary');
    let checked: Plan | null = null;

    const confirm = button('Check plan', 'import-confirm', () => {
      if (checked) {
        const stored = savePlan(paste.uid, checked);
        dialog.close();
        paste.onSaved(checked, stored);
        return;
      }
      const result = parsePlanText(box.value);
      const why = result.ok ? refusedPeriod(result.value.period, paste.current, paste.records) : result.error;
      if (!result.ok || why) return showError(error, why!);
      checked = result.value;
      error.hidden = true;
      shown.replaceChildren(...planSummary(checked, paste));
      confirm.textContent = 'Save Plan';
    });
    box.addEventListener('input', () => {
      checked = null;
      error.hidden = true;
      shown.replaceChildren();
      confirm.textContent = 'Check plan';
    });

    dialog.append(el('h2', '', 'Paste a plan'), box, error, shown, actions(dialog, confirm));
  });
}

export function openRenameSharedDialog({ id, name }: SharedRoster, onChange: () => void): void {
  openDialog('import-dialog', (dialog) => {
    const label = el('label', 'roster-uid', 'Name ');
    const input = el('input', 'uid-nickname-input');
    input.value = name;
    label.appendChild(input);
    const error = alertLine();
    const save = button('Save', 'import-confirm', () => {
      if (!input.value.trim()) return showError(error, 'Give the roster a name.');
      if (!renameShared(id, input.value)) {
        return showError(error, "That name couldn't be saved. Another Shared roster may have it.");
      }
      dialog.close();
      onChange();
    });
    dialog.append(el('h2', '', 'Rename Shared roster'), label, error, actions(dialog, save));
  });
}

export function openRemoveSharedDialog({ id, name }: SharedRoster, onChange: () => void): void {
  openDialog('uid-dialog', (dialog) => {
    const error = alertLine();
    const row = el('div', 'uid-dialog-actions');
    row.append(
      button('Cancel', 'uid-dialog-cancel', () => dialog.close()),
      button('Remove roster', 'uid-dialog-danger', () => {
        if (!removeShared(id)) {
          return showError(error, "This browser couldn't remove it: its storage is full or blocked.");
        }
        dialog.close();
        onChange();
      }),
    );
    dialog.append(
      el('h2', '', 'Remove Shared roster'),
      el('p', 'uid-dialog-warning', `Remove ${name} and its Plans from this device?`),
      error,
      row,
    );
  });
}
