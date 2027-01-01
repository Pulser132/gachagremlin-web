/**
 * The per-game account switcher: a dropdown to swap between saved UIDs, plus
 * Rename (set a nickname) and a guarded Remove (delete all of a UID's pulls
 * behind a confirmation checkbox). Storage already keys accounts by (game,
 * uid); this is the UI over `listAccounts` / `setActiveUid` / `setNickname` /
 * `deleteAccount` in src/data/wishes/store.ts.
 */
import { scheduleSync } from '../data/cloud/sync.ts';
import { hasPlans } from '../data/endgame/planStore.ts';
import { loadRoster } from '../data/endgame/rosterStore.ts';
import { GAME_BANNER_CONFIGS } from '../data/wishes/banners.ts';
import { deleteAccount, getActiveUid, listAccounts, loadAccount, setActiveUid, setNickname } from '../data/wishes/store.ts';
import type { GameKey } from '../types.ts';
import { openDialog } from './dom.ts';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  opts: { className?: string; text?: string } = {},
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (opts.className) node.className = opts.className;
  if (opts.text !== undefined) node.textContent = opts.text;
  return node;
}

function accountLabel(uid: string, nickname?: string): string {
  return nickname ? `${nickname} · ${uid}` : uid;
}

function openRenameDialog(game: GameKey, uid: string, current: string | undefined, onChange: () => void): void {
  openDialog('uid-dialog', (dialog) => {
    dialog.appendChild(el('h2', { text: 'Rename account' }));
    dialog.appendChild(el('p', { className: 'uid-dialog-sub', text: `UID ${uid}` }));

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'uid-nickname-input';
    input.placeholder = 'Nickname (e.g. Main, Alt)';
    input.value = current ?? '';
    input.setAttribute('aria-label', 'Account nickname');
    input.maxLength = 40;
    dialog.appendChild(input);

    const actions = el('div', { className: 'uid-dialog-actions' });
    const cancel = el('button', { className: 'uid-dialog-cancel', text: 'Cancel' });
    cancel.type = 'button';
    cancel.addEventListener('click', () => dialog.close());
    const save = el('button', { className: 'uid-dialog-confirm', text: 'Save' });
    save.type = 'button';
    save.addEventListener('click', () => {
      setNickname(game, uid, input.value);
      dialog.close();
      onChange();
      // A rename carries its own timestamp, so the merge resolves it
      // last-write-wins against other devices.
      scheduleSync('merge');
    });
    actions.append(cancel, save);
    dialog.appendChild(actions);
  });
}

function openDeleteDialog(game: GameKey, uid: string, nickname: string | undefined, onChange: () => void): void {
  const account = loadAccount(game, uid);
  const count = account?.items.length ?? 0;
  const itemLabel = GAME_BANNER_CONFIGS[game].itemLabel.toLowerCase();

  const hasRoster = game === 'hsr' && loadRoster(uid) !== null;
  const plans = game === 'hsr' && hasPlans(uid);
  const planned = [hasRoster && 'Roster', plans && 'Plans'].filter(Boolean).join(' and ');
  // A planner-only account has no pulls to speak of.
  const planner = !!planned && !account?.updatedAt;
  const what = planner ? `the ${planned}` : `all ${count} imported ${itemLabel}${planned ? ` and its ${planned}` : ''}`;
  const confirmWhat = planner ? `the ${planned}` : `all ${itemLabel}${planned ? ` and the ${planned}` : ''}`;

  openDialog('uid-dialog', (dialog) => {
    dialog.appendChild(el('h2', { text: 'Remove account' }));
    dialog.appendChild(
      el('p', {
        className: 'uid-dialog-warning',
        text: `This permanently deletes ${what} for ${accountLabel(uid, nickname)} from this browser. It cannot be undone.`,
      }),
    );
    dialog.appendChild(
      el('p', {
        className: 'uid-dialog-sub',
        text: 'Export a backup first if you might want this data back and haven’t synced it elsewhere.',
      }),
    );

    const confirmRow = el('label', { className: 'uid-delete-confirm' });
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    confirmRow.appendChild(checkbox);
    confirmRow.appendChild(document.createTextNode(` I understand this deletes ${confirmWhat} for UID ${uid}.`));
    dialog.appendChild(confirmRow);

    const actions = el('div', { className: 'uid-dialog-actions' });
    const cancel = el('button', { className: 'uid-dialog-cancel', text: 'Cancel' });
    cancel.type = 'button';
    cancel.addEventListener('click', () => dialog.close());
    const del = el('button', { className: 'uid-dialog-danger', text: 'Delete' }) as HTMLButtonElement;
    del.type = 'button';
    del.disabled = true;
    checkbox.addEventListener('change', () => {
      del.disabled = !checkbox.checked;
    });
    del.addEventListener('click', () => {
      if (!checkbox.checked) return;
      deleteAccount(game, uid);
      dialog.close();
      onChange();
      // Destructive: pulling first would merge the account straight back in
      // from the cloud copy, so overwrite it instead. Bounded — another
      // device still holding this account re-adds it on its next sync.
      scheduleSync('push-only');
    });
    actions.append(cancel, del);
    dialog.appendChild(actions);
  });
}

/** Renders the account switcher for `game`, or null when nothing is stored.
 * `switchOnly` leaves out Rename and Remove, for a view that changes nothing. */
export function renderUidSwitcher(
  game: GameKey,
  onChange: () => void,
  { switchOnly = false } = {},
): HTMLElement | null {
  const accounts = listAccounts(game);
  if (accounts.length === 0) return null;

  const activeUid = getActiveUid(game);
  const wrap = el('div', { className: 'uid-switcher' });

  const select = document.createElement('select');
  select.className = 'uid-select';
  select.setAttribute('aria-label', 'Switch account (UID)');
  for (const { uid, nickname } of accounts) {
    const opt = document.createElement('option');
    opt.value = uid;
    opt.textContent = accountLabel(uid, nickname);
    if (uid === activeUid) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    setActiveUid(game, select.value);
    onChange();
    // Deliberately no scheduleSync: which account you're looking at is a
    // device-local view concern, not data worth a round-trip. It rides along
    // on the next sync, and cloud pulls won't yank it (fill-if-absent).
  });
  wrap.appendChild(select);
  if (switchOnly) return wrap;

  const active = accounts.find((a) => a.uid === activeUid) ?? accounts[0];

  const renameBtn = el('button', { className: 'uid-action', text: 'Rename' });
  renameBtn.type = 'button';
  renameBtn.addEventListener('click', () => openRenameDialog(game, active.uid, active.nickname, onChange));
  wrap.appendChild(renameBtn);

  const removeBtn = el('button', { className: 'uid-action uid-action-danger', text: 'Remove' });
  removeBtn.type = 'button';
  removeBtn.addEventListener('click', () => openDeleteDialog(game, active.uid, active.nickname, onChange));
  wrap.appendChild(removeBtn);

  return wrap;
}
