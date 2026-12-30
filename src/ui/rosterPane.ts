/**
 * The Endgame tab's Roster: the account line with Import and Clear, the
 * filters, and a tile per character.
 */
import { CHARACTERS } from '../data/endgame/characters.ts';
import { filterRoster, type RosterEntry, type RosterFilters } from '../data/endgame/roster.ts';
import type { Copy } from '../data/endgame/plan.ts';
import { scheduleSync } from '../data/cloud/sync.ts';
import { clearRoster, type Roster } from '../data/endgame/rosterStore.ts';
import { button, characterCount, el, openDialog } from './dom.ts';
import { characterTile, draggable } from './endgameTile.ts';
import { openRosterImportDialog } from './rosterImportDialog.ts';
import { renderUidSwitcher } from './uidSwitcher.ts';

export function createRosterFilters(): RosterFilters {
  return { name: '', path: '', element: '', show: 'all' };
}

const SHOW: [RosterFilters['show'], string][] = [
  ['all', 'Everyone'],
  ['owned', 'Owned'],
  ['usable', 'Usable now'],
  ['banned', 'Banned'],
];

function openClearDialog(uid: string, onChange: () => void): void {
  openDialog('uid-dialog', (dialog) => {
    const actions = el('div', 'uid-dialog-actions');
    actions.append(
      button('Cancel', 'uid-dialog-cancel', () => dialog.close()),
      button('Clear Roster', 'uid-dialog-danger', () => {
        clearRoster(uid);
        dialog.close();
        onChange();
        // The clear is timestamped, so pulling first doesn't undo it.
        scheduleSync('merge');
      }),
    );
    dialog.append(
      el('h2', '', 'Clear Roster'),
      el('p', 'uid-dialog-warning', `Remove the imported Roster and Hand marks for UID ${uid}? The account stays.`),
      actions,
    );
  });
}

function accountBar(uid: string, roster: Roster | null, owned: number, onChange: () => void): HTMLElement {
  const bar = el('div', 'endgame-account');
  const switcher = renderUidSwitcher('hsr', onChange);
  if (switcher) bar.appendChild(switcher);
  const marked = owned ? `${characterCount(owned)} marked by hand` : 'no roster imported';
  const held = roster ? characterCount(owned) : marked;
  const clear = button('Clear', 'uid-action uid-action-danger', () => openClearDialog(uid, onChange));
  clear.disabled = !roster && !owned;
  bar.append(
    el('span', 'endgame-account-line', `UID ${uid} · ${held}`),
    button('Import', 'uid-action', () => openRosterImportDialog(onChange)),
    clear,
  );
  return bar;
}

function select(label: string, all: string, values: string[], chosen: string, onPick: (value: string) => void) {
  const node = el('select', 'endgame-select');
  node.setAttribute('aria-label', label);
  for (const value of ['', ...values]) {
    const option = el('option', '', value || all);
    option.value = value;
    node.appendChild(option);
  }
  node.value = chosen;
  node.addEventListener('change', () => onPick(node.value));
  return node;
}

/** Picking the Challenge team from the Roster. */
export interface TeamPick {
  /** What a picked character's tile shows; null for one not picked. */
  picked: (key: string) => { uses: number; conflicts?: string[]; copy: Copy } | null;
  toggle: (key: string) => void;
}

/** `uid` and `team` are null with no account. `filters` is updated in place. */
export function renderRosterPane(
  uid: string | null,
  roster: Roster | null,
  entries: RosterEntry[],
  filters: RosterFilters,
  team: TeamPick | null,
  onChange: () => void,
): HTMLElement {
  const pane = el('section', 'endgame-pane endgame-roster');
  pane.appendChild(el('h2', '', 'Roster'));
  if (uid) pane.appendChild(accountBar(uid, roster, entries.filter((e) => e.owned).length, onChange));

  const grid = el('ul', 'endgame-grid');
  const none = el('p', 'endgame-roster-none empty', 'No characters match these filters.');
  const show = SHOW.map(([value, label]) =>
    button(label, 'endgame-show', () => {
      filters.show = value;
      draw();
    }),
  );
  // Only the grid is redrawn, so the filter in use keeps focus.
  const draw = () => {
    show.forEach((btn, i) => btn.setAttribute('aria-pressed', String(SHOW[i][0] === filters.show)));
    const matching = filterRoster(entries, filters);
    grid.replaceChildren(
      ...matching.map((entry) => {
        const item = el('li');
        const picked = team?.picked(entry.key);
        const tile = characterTile(
          entry,
          team
            ? { onPress: () => team.toggle(entry.key), pressed: !!picked, focus: `roster:${entry.key}`, ...picked }
            : {},
        );
        if (team) draggable(tile, { key: entry.key });
        item.appendChild(tile);
        return item;
      }),
    );
    none.hidden = matching.length > 0;
  };

  const search = el('input', 'endgame-search');
  search.type = 'search';
  search.placeholder = 'Search name';
  search.setAttribute('aria-label', 'Search by name');
  search.value = filters.name;
  search.addEventListener('input', () => {
    filters.name = search.value;
    draw();
  });

  // The listed values, so that a Path or element nobody has yet is not offered.
  const values = <K extends 'path' | 'element'>(key: K) => [...new Set(CHARACTERS.map((c) => c[key]))].sort();
  const bar = el('div', 'endgame-filters');
  bar.append(
    search,
    select('Path', 'All Paths', values('path'), filters.path, (value) => {
      filters.path = value as RosterFilters['path'];
      draw();
    }),
    select('Element', 'All elements', values('element'), filters.element, (value) => {
      filters.element = value as RosterFilters['element'];
      draw();
    }),
    ...show,
  );

  draw();
  pane.append(bar, grid, none);
  return pane;
}
