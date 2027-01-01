/** The character tile the Endgame panes share, and dragging characters about. */
import { MAX_USES, type Copy, type SlotRef } from '../data/endgame/plan.ts';
import type { RosterEntry } from '../data/endgame/roster.ts';
import { portraitUrl } from '../data/wishes/portraits/resolve.ts';
import { el } from './dom.ts';

const ROLES = [
  { key: 'trial', mark: 'T', title: 'Trial character', label: 'trial character' },
  { key: 'fortune', mark: '★', title: 'Fortune Sailmate', label: 'Fortune Sailmate' },
  { key: 'fairwind', mark: '≋', title: 'Fairwind Sailmate', label: 'Fairwind Sailmate' },
] as const;

const LOANS: Partial<Record<Copy, string>> = { trial: 'Trial copy', borrowed: 'Borrowed' };

function initials(name: string): string {
  return name.split(/[\s•()]+/).filter(Boolean).map((word) => word[0]).slice(0, 2).join('');
}

/** Initials, covered by the portrait when the site has one that loads. */
export function face(entry: RosterEntry): HTMLElement {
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
    img.draggable = false;
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => img.remove());
    img.src = url;
    box.appendChild(img);
  }
  return box;
}

export interface TileOptions {
  /** Makes the tile a button. */
  onPress?: () => void;
  /** For a tile that is on or off. */
  pressed?: boolean;
  /** Names the control, so the keyboard can be put back on it after a redraw. */
  focus?: string;
  /** Times used on the played stages; shown as pips. */
  uses?: number;
  /** The copy the Plan uses, for a team character; a loan is labelled. */
  copy?: Copy;
  conflicts?: string[];
  /** Spells the reasons out on the tile, not just in its label. */
  showReasons?: boolean;
  /** Goes first in the label, e.g. a stage slot's name. */
  prefix?: string;
}

export function characterTile(entry: RosterEntry, options: TileOptions = {}): HTMLElement {
  const { onPress, pressed, focus, uses, copy, conflicts = [], showReasons, prefix } = options;
  const loan = copy && LOANS[copy];
  const node = el(onPress ? 'button' : 'div', `endgame-tile rarity-${entry.rarity}`);
  node.classList.toggle('faded', !entry.owned);
  node.classList.toggle('banned', entry.banned);
  node.classList.toggle('conflict', conflicts.length > 0);
  const roles = ROLES.filter(({ key }) => entry[key]);
  const details = [
    entry.name,
    entry.path ?? 'Path unknown',
    entry.element ?? 'element unknown',
    entry.banned && 'banned',
    entry.owned ? 'owned' : 'not owned',
    ...roles.map((role) => role.label),
    loan?.toLowerCase(),
    uses !== undefined && `used ${uses} of ${MAX_USES}`,
    ...conflicts.map((why) => `Conflict: ${why}`),
  ].filter(Boolean).join(', ');
  const label = prefix ? `${prefix}: ${details}` : details;
  node.setAttribute('aria-label', label);
  node.title = label;
  if (node instanceof HTMLButtonElement) {
    node.type = 'button';
    node.addEventListener('click', onPress!);
    if (pressed !== undefined) node.setAttribute('aria-pressed', String(pressed));
  } else {
    node.setAttribute('role', 'img');
  }
  if (focus) node.dataset.focus = focus;

  const badges = el('span', 'endgame-badges');
  for (const { key, mark, title } of roles) {
    const badge = el('b', `endgame-badge ${key}`, mark);
    badge.title = title;
    badges.appendChild(badge);
  }
  node.append(face(entry), badges, el('span', 'endgame-name', entry.name));
  if (entry.banned) node.appendChild(el('span', 'endgame-ban', 'Banned'));
  if (loan) node.appendChild(el('span', 'endgame-copy', loan));
  if (uses !== undefined) {
    const over = uses > MAX_USES;
    const pips = over ? `${uses}/${MAX_USES}` : '●'.repeat(uses) + '○'.repeat(MAX_USES - uses);
    node.appendChild(el('span', over ? 'endgame-pips over' : 'endgame-pips', pips));
  }
  if (showReasons) {
    for (const why of conflicts) node.appendChild(el('span', 'endgame-conflict', why));
  } else if (conflicts.length) {
    node.appendChild(el('span', 'endgame-conflict', '⚠'));
  }
  return node;
}

const DRAG_TYPE = 'application/x-gachagremlin-character';

/** What is being dragged: a character, from a stage slot if `from` is set. */
export interface Dragged {
  key: string;
  from?: SlotRef;
}

export function draggable(node: HTMLElement, dragged: Dragged): void {
  node.draggable = true;
  node.addEventListener('dragstart', (event) => {
    event.dataTransfer?.setData(DRAG_TYPE, JSON.stringify(dragged));
  });
}

export function dropTarget(node: HTMLElement, onDrop: (dragged: Dragged) => void): void {
  node.addEventListener('dragover', (event) => {
    if (event.dataTransfer?.types.includes(DRAG_TYPE)) event.preventDefault();
  });
  node.addEventListener('drop', (event) => {
    const data = event.dataTransfer?.getData(DRAG_TYPE);
    if (!data) return;
    event.preventDefault();
    event.stopPropagation();
    onDrop(JSON.parse(data) as Dragged);
  });
}
