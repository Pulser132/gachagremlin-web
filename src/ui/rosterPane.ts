/**
 * The Endgame tab's Roster: the account line with Import and Clear, the
 * filters, and a tile per character.
 */
import { CHARACTERS } from '../data/endgame/characters.ts';
import type { PeriodRecord } from '../data/endgame/periods.ts';
import { filterRoster, rosterEntries, type RosterEntry, type RosterFilters } from '../data/endgame/roster.ts';
import { clearRoster, type Roster } from '../data/endgame/rosterStore.ts';
import { portraitUrl } from '../data/wishes/portraits/resolve.ts';
import { button, characterCount, el, openDialog } from './dom.ts';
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

const ROLES = [
  { key: 'trial', mark: 'T', title: 'Trial character', label: 'trial character' },
  { key: 'fortune', mark: '★', title: 'Fortune Sailmate', label: 'Fortune Sailmate' },
  { key: 'fairwind', mark: '≋', title: 'Fairwind Sailmate', label: 'Fairwind Sailmate' },
] as const;

function initials(name: string): string {
  return name.split(/[\s•()]+/).filter(Boolean).map((word) => word[0]).slice(0, 2).join('');
}

/** Initials, covered by the portrait when the site has one that loads. */
function face(entry: RosterEntry): HTMLElement {
  const box = el('span', 'endgame-face');
  box.appendChild(el('span', '', initials(entry.name)));
  const url =
    entry.portrait &&
    portraitUrl(
      { id: '', bannerType: '', time: '', name: entry.portrait, itemType: 'Character', rank: String(entry.rarity) },
      'hsr',
    );
  if (url) {
    const img = el('img');
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.remove());
    img.src = url;
    box.appendChild(img);
  }
  return box;
}

function tile(entry: RosterEntry): HTMLElement {
  const node = el('div', `endgame-tile rarity-${entry.rarity}`);
  node.classList.toggle('faded', !entry.owned);
  node.classList.toggle('banned', entry.banned);
  const roles = ROLES.filter(({ key }) => entry[key]);
  const label = [
    entry.name,
    entry.path ?? 'Path unknown',
    entry.element ?? 'element unknown',
    entry.banned && 'banned',
    entry.owned ? 'owned' : 'not owned',
    ...roles.map((role) => role.label),
  ].filter(Boolean).join(', ');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', label);
  node.title = label;

  const badges = el('span', 'endgame-badges');
  for (const { key, mark, title } of roles) {
    const badge = el('b', `endgame-badge ${key}`, mark);
    badge.title = title;
    badges.appendChild(badge);
  }
  node.append(face(entry), badges, el('span', 'endgame-name', entry.name));
  if (entry.banned) node.appendChild(el('span', 'endgame-ban', 'Banned'));
  return node;
}

function openClearDialog(uid: string, onChange: () => void): void {
  openDialog('uid-dialog', (dialog) => {
    const actions = el('div', 'uid-dialog-actions');
    actions.append(
      button('Cancel', 'uid-dialog-cancel', () => dialog.close()),
      button('Clear Roster', 'uid-dialog-danger', () => {
        clearRoster(uid);
        dialog.close();
        onChange();
      }),
    );
    dialog.append(
      el('h2', '', 'Clear Roster'),
      el('p', 'uid-dialog-warning', `Remove the imported Roster for UID ${uid}? The account stays.`),
      actions,
    );
  });
}

function accountBar(uid: string, roster: Roster | null, onChange: () => void): HTMLElement {
  const bar = el('div', 'endgame-account');
  const switcher = renderUidSwitcher('hsr', onChange);
  if (switcher) bar.appendChild(switcher);
  const count = roster?.characters.length;
  const held = count === undefined ? 'no roster imported' : characterCount(count);
  const clear = button('Clear', 'uid-action uid-action-danger', () => openClearDialog(uid, onChange));
  clear.disabled = !roster;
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

/** `uid` is null with no account. `filters` is updated in place. */
export function renderRosterPane(
  uid: string | null,
  roster: Roster | null,
  record: PeriodRecord | null,
  filters: RosterFilters,
  onChange: () => void,
): HTMLElement {
  const pane = el('section', 'endgame-roster');
  pane.appendChild(el('h2', '', 'Roster'));
  if (uid) pane.appendChild(accountBar(uid, roster, onChange));

  const entries = rosterEntries(roster?.characters ?? null, record);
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
        item.appendChild(tile(entry));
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
