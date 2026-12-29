/**
 * The Roster import: HoYoLAB steps, a UID and a paste box, then a summary to
 * confirm. Nothing is stored before the confirmation, and there is no file
 * upload.
 */
import { scheduleSync } from '../data/cloud/sync.ts';
import { isUid, parseRosterPaste, UID_HINT, type RosterCharacter } from '../data/endgame/rosterImport.ts';
import { saveRoster } from '../data/endgame/rosterStore.ts';
import { getActiveUid } from '../data/wishes/store.ts';
import { button, characterCount, el, openDialog } from './dom.ts';

const STEPS = [
  'On a computer, sign in at HoYoLAB (hoyolab.com) and open your Battle Records for Honkai: Star Rail.',
  'Press F12 to open the developer tools, and pick the Network tab.',
  'Open your all-characters page (or one character). The home page alone is not enough.',
  'Find the "avatar/info" request, open its Response tab, and copy all of it.',
  'Paste it below. Copy only the response: a cURL or HAR copy of the request contains your login data.',
];

export function openRosterImportDialog(onImported: () => void): void {
  openDialog('import-dialog roster-dialog', (dialog) => {
    dialog.appendChild(el('h2', '', 'Import Roster'));
    const steps = el('ol', 'import-steps');
    for (const step of STEPS) steps.appendChild(el('li', '', step));

    const uidLabel = el('label', 'roster-uid', 'UID ');
    const uid = el('input', 'uid-nickname-input');
    uid.inputMode = 'numeric';
    uid.value = getActiveUid('hsr') ?? '';
    uidLabel.appendChild(uid);

    const paste = el('textarea', 'import-textarea');
    paste.rows = 8;
    paste.setAttribute('aria-label', 'Pasted HoYoLAB response');
    paste.placeholder = 'Paste the copied response here…';

    const error = el('p', 'import-error');
    error.setAttribute('role', 'alert');
    const summary = el('p', 'import-status');
    summary.setAttribute('role', 'status');

    /** Set once the paste has been checked and is waiting to be confirmed. */
    let checked: { uid: string; characters: RosterCharacter[] } | null = null;

    const check = () => {
      const id = uid.value.trim();
      const result = isUid(id) ? parseRosterPaste(paste.value) : { ok: false as const, error: UID_HINT };
      if (!result.ok) {
        error.textContent = result.error;
        error.hidden = false;
        return;
      }
      checked = { uid: id, characters: result.characters };
      error.hidden = true;
      summary.textContent = `${characterCount(result.characters.length)} for UID ${id}.`;
      summary.hidden = false;
      confirm.textContent = 'Confirm';
    };

    const confirm = button('Import', 'import-confirm', () => {
      if (!checked) return check();
      if (!saveRoster(checked.uid, checked.characters)) {
        error.textContent = "The Roster couldn't be saved: this browser's storage is full or blocked.";
        error.hidden = false;
        return;
      }
      dialog.close();
      onImported();
      scheduleSync('merge');
    });

    const reset = () => {
      checked = null;
      error.hidden = summary.hidden = true;
      confirm.textContent = 'Import';
    };
    uid.addEventListener('input', reset);
    paste.addEventListener('input', reset);
    reset();

    const actions = el('div', 'import-actions');
    actions.append(button('Cancel', 'import-cancel', () => dialog.close()), confirm);
    dialog.append(steps, uidLabel, paste, error, summary, actions);
  });
}
