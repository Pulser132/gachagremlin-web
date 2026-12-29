/** The Star Rail Endgame tab: its header and the Roster, Challenge team and
 * Stages panes, or a start panel in place of the last two when there is no
 * account. */
import { ASSUMED_RULES, serverUnix, type ShownPeriod, type Stage } from '../data/endgame/periods.ts';
import {
  addToTeam,
  conflicts,
  filledSlots,
  removeFromTeam,
  STAGE_SIZE,
  stagesByNumber,
  TEAM_SIZE,
  type Plan,
} from '../data/endgame/plan.ts';
import { loadPlan, savePlan } from '../data/endgame/planStore.ts';
import { rosterEntries, type RosterEntry, type RosterFilters } from '../data/endgame/roster.ts';
import { isUid, UID_HINT } from '../data/endgame/rosterImport.ts';
import { loadRoster } from '../data/endgame/rosterStore.ts';
import { ensureAccount, getActiveAccount } from '../data/wishes/store.ts';
import type { Region } from '../types.ts';
import { button, el } from './dom.ts';
import { formatAbsolute } from './format.ts';
import { openRosterImportDialog } from './rosterImportDialog.ts';
import { stagesPane, teamPane } from './planPanes.ts';
import { createRosterFilters, renderRosterPane, type TeamPick } from './rosterPane.ts';

const PREVIEW = 'Preview, may change';
const DIFFICULTIES = [1, 2, 3, 4];
/** The only Difficulty with anything announced about it. */
const PLANNED_DIFFICULTY = 4;

/** What the player has picked on the tab, kept across redraws. */
export interface EndgameState {
  difficulty: number;
  filters: RosterFilters;
  /** The character picked up, waiting for a slot. */
  held: string | null;
  /** The pane a narrow screen shows. */
  pane: 'roster' | 'team' | 'stages';
  unsaved: { uid: string; plan: Plan } | null;
}

export function createEndgameState(): EndgameState {
  return { difficulty: PLANNED_DIFFICULTY, filters: createRosterFilters(), held: null, pane: 'roster', unsaved: null };
}

function radio(name: string, value: string, label: string, checked: boolean, onPick: () => void): HTMLElement {
  const wrap = el('label', 'endgame-option');
  const input = el('input');
  input.type = 'radio';
  input.name = name;
  input.value = value;
  input.checked = checked;
  input.addEventListener('change', onPick);
  wrap.append(input, el('span', '', label));
  return wrap;
}

function group(className: string, legend: string): HTMLFieldSetElement {
  const set = el('fieldset', className);
  set.appendChild(el('legend', '', legend));
  return set;
}

/** Marks an announced value as a Preview until its section is confirmed. */
function labelled(line: string, confirmed: boolean | undefined): string {
  return confirmed ? line : `${line} · ${PREVIEW}`;
}

function datesLine({ record }: ShownPeriod, region: Region): string {
  const date = (walltime?: string) => (walltime ? formatAbsolute(serverUnix(walltime, region)) : 'Not announced');
  const line = `Starts: ${date(record?.start)} · Ends: ${date(record?.end)}`;
  return record?.start || record?.end ? labelled(line, record.confirmed?.dates) : line;
}

function bansLine({ record }: ShownPeriod): string {
  if (!record) return "Details not announced. Bans aren't being checked.";
  const { bannedPaths, bannedElements } = record;
  if (!bannedPaths && !bannedElements) return 'Banned: Not announced';
  const parts: string[] = [...(bannedPaths ?? []), ...(bannedElements ?? [])];
  if (!parts.length) parts.push('none');
  if (!bannedPaths) parts.push('Paths not announced');
  if (!bannedElements) parts.push('elements not announced');
  return labelled(`Banned: ${parts.join(', ')}`, record.confirmed?.bans);
}

function assumedNote(): HTMLElement {
  const details = el('details', 'endgame-assumed');
  details.appendChild(el('summary', '', 'Some rules are assumed until the mode is live'));
  const list = el('ul');
  for (const rule of ASSUMED_RULES) list.appendChild(el('li', '', rule));
  details.appendChild(list);
  return details;
}

/** What a player with no account gets instead of the team and stages. */
function startPanel(onChange: () => void): HTMLElement {
  const panel = el('section', 'endgame-start');
  const form = el('form', 'endgame-start-uid');
  const label = el('label', '', 'UID ');
  const input = el('input', 'uid-nickname-input');
  input.inputMode = 'numeric';
  label.appendChild(input);
  const submit = el('button', 'uid-action', 'Use this UID');
  const error = el('p', 'import-error');
  error.setAttribute('role', 'alert');
  error.hidden = true;
  form.append(label, submit, error);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const uid = input.value.trim();
    if (!isUid(uid)) {
      error.textContent = UID_HINT;
      error.hidden = false;
      return;
    }
    ensureAccount('hsr', uid);
    onChange();
  });
  panel.append(
    el('h2', '', 'Start a plan'),
    el('p', '', 'Type your UID, or import your Roster from HoYoLAB.'),
    form,
    button('Import a roster', 'import-button', () => openRosterImportDialog(onChange)),
  );
  return panel;
}

/** Names a control well enough to find it again after a redraw. */
function focusKey(node: Element): string {
  const named = (node as HTMLElement).dataset.focus;
  if (named) return named;
  const input = node as HTMLInputElement;
  const label = node.getAttribute('aria-label') ?? (node.tagName === 'INPUT' ? `${input.name}=${input.value}` : node.textContent);
  return `${node.tagName} ${label}`;
}

/** Runs `draw`, which replaces the tab inside `container`, then puts the
 * scrolling and the keyboard back where they were: on the same control, the
 * one it named as next, or the account switcher. */
export function redrawKeepingFocus(container: HTMLElement, draw: () => void): void {
  const focused = document.activeElement as HTMLElement | null;
  const inside = !!focused && !!container.querySelector('.endgame')?.contains(focused);
  const key = inside ? focusKey(focused) : null;
  const next = inside ? focused.dataset.focusNext : undefined;
  const scrolled = [...container.querySelectorAll('.endgame-pane')].map((pane) => pane.scrollTop);
  const y = window.scrollY;
  draw();
  container.querySelectorAll('.endgame-pane').forEach((pane, i) => (pane.scrollTop = scrolled[i] ?? 0));
  window.scrollTo(0, y);
  if (!key) return;
  const controls = [...container.querySelectorAll<HTMLButtonElement>('button, input, select, summary')];
  const find = (wanted: string) => controls.find((node) => !node.disabled && focusKey(node) === wanted);
  const same = find(key) ?? (next ? find(next) : undefined);
  (same ?? container.querySelector<HTMLElement>('.endgame-account .uid-select'))?.focus({ preventScroll: true });
}

/** The entry for a team character that neither the list nor the Roster has any more. */
function unknownEntry(key: string): RosterEntry {
  return {
    key, name: 'Unknown character', path: null, element: null, rarity: 4, portrait: null,
    owned: false, banned: false, trial: false, fortune: false, fairwind: false,
  };
}

function countsLine(plan: Plan, layout: Stage[] | undefined, conflicts: Map<string, string[]>): string {
  const total = [...conflicts.values()].reduce((n, why) => n + why.length, 0);
  const found = total ? `⚠ ${total} Conflict${total === 1 ? '' : 's'}` : 'No Conflicts';
  const slots = stagesByNumber(layout).size * STAGE_SIZE;
  return `Team ${plan.team.length}/${TEAM_SIZE} · Slots ${filledSlots(plan, layout)}/${slots} · ${found}`;
}

function paneTabs(state: EndgameState, plan: Plan, layout: Stage[] | undefined, edit: HTMLElement): HTMLElement {
  const nav = el('nav', 'endgame-tabs');
  nav.setAttribute('aria-label', 'Planner pane');
  const panes: [EndgameState['pane'], string][] = [
    ['roster', 'Roster'],
    ['team', `Team ${plan.team.length}/${TEAM_SIZE}`],
    ['stages', `Stages ${filledSlots(plan, layout)}/${stagesByNumber(layout).size * STAGE_SIZE}`],
  ];
  const tabs = panes.map(([pane, label]) =>
    button(label, 'endgame-show', () => {
      state.pane = pane;
      show();
    }),
  );
  const show = () => {
    edit.dataset.pane = state.pane;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-pressed', String(panes[i][0] === state.pane));
      tab.dataset.focus = `pane:${panes[i][0]}`;
    });
  };
  show();
  nav.append(...tabs);
  return nav;
}

/** `onChange` redraws the tab after the account, its Roster or its Plan changes. */
export function renderEndgameView(
  period: ShownPeriod,
  region: Region,
  state: EndgameState,
  onChange: () => void = () => {},
): HTMLElement {
  const view = el('div', 'endgame');

  const modes = el('nav', 'endgame-modes');
  modes.setAttribute('aria-label', 'Endgame mode');
  const mode = el('button', 'view-tab', "Isee's Odyssey");
  mode.type = 'button';
  mode.setAttribute('aria-pressed', 'true');
  modes.appendChild(mode);

  const placeholder = el('p', 'endgame-placeholder empty');
  const uid = getActiveAccount('hsr')?.uid ?? null;
  const roster = uid ? loadRoster(uid) : null;
  const { record } = period;
  const entries = rosterEntries(roster?.characters ?? null, record);
  const byKey = new Map(entries.map((e) => [e.key, e]));

  // A Plan the browser refused to store stays on screen until one is stored.
  const kept = state.unsaved;
  const unsaved = kept && kept.uid === uid && kept.plan.period === period.number ? kept.plan : null;
  const plan = uid ? (unsaved ?? loadPlan(uid, period.number)) : null;
  const change = (next: Plan) => {
    state.unsaved = savePlan(uid!, next) ? null : { uid: uid!, plan: next };
    onChange();
  };
  const hold = (key: string | null) => {
    state.held = key;
    onChange();
  };

  const edit = el('div', 'endgame-edit');
  const team: TeamPick | null = plan && {
    has: (key) => plan.team.includes(key),
    toggle: (key) => change(plan.team.includes(key) ? removeFromTeam(plan, key) : addToTeam(plan, key)),
  };
  edit.appendChild(renderRosterPane(uid, roster, entries, state.filters, team, onChange));

  const planned: HTMLElement[] = [];
  const bar = el('div', 'endgame-planbar');
  if (plan) {
    const conflictsFound = conflicts(plan, record, entries);
    const panes = {
      plan,
      layout: record?.stages,
      entry: (key: string) => byKey.get(key) ?? unknownEntry(key),
      conflicts: conflictsFound,
      held: state.held && plan.team.includes(state.held) ? state.held : null,
      hold,
      change,
    };
    const preview = record?.stages && record.confirmed?.stages ? null : PREVIEW;
    bar.appendChild(el('p', 'endgame-counts', countsLine(plan, record?.stages, conflictsFound)));
    if (unsaved) {
      const alert = el('p', 'endgame-unsaved import-error', "This browser couldn't save your Plan.");
      alert.setAttribute('role', 'alert');
      bar.appendChild(alert);
    }
    const tabs = paneTabs(state, plan, record?.stages, edit);
    const planTeam = teamPane(panes);
    const stages = stagesPane(panes, preview);
    edit.append(planTeam, stages);
    planned.push(bar, planTeam, stages, tabs);
    if (panes.held) {
      view.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') hold(null);
      });
    }
  } else {
    edit.appendChild(startPanel(onChange));
  }

  const showDifficulty = () => {
    const shown = state.difficulty === PLANNED_DIFFICULTY;
    for (const node of planned) node.hidden = !shown;
    // With nothing to plan there is one pane to see besides the message.
    edit.classList.toggle('unplanned', !shown || !plan);
    placeholder.hidden = shown;
    placeholder.textContent = shown ? '' : `No information is available yet for Difficulty ${state.difficulty}.`;
  };
  const difficulty = group('endgame-difficulty', 'Difficulty');
  for (const n of DIFFICULTIES) {
    difficulty.appendChild(
      radio('endgame-difficulty', String(n), String(n), n === state.difficulty, () => {
        state.difficulty = n;
        showDifficulty();
      }),
    );
  }
  showDifficulty();

  const summary = el('div', 'endgame-summary');
  summary.append(
    el('strong', 'endgame-period', `Period ${period.number} · ${period.status === 'running' ? 'Current' : 'Upcoming'}`),
    el('span', 'endgame-bans', bansLine(period)),
    el('span', 'endgame-dates', datesLine(period, region)),
  );

  view.append(modes, difficulty, summary, assumedNote(), bar, placeholder, edit);
  if (plan) view.appendChild(planned.at(-1)!);
  return view;
}
