/** The Star Rail Endgame tab: its header and the Roster, Challenge team and
 * Stages panes, or a start panel in place of the last two when there is no
 * account. The Board shows the same Plan view-only, and a past period's Plan is
 * always read-only. */
import {
  ASSUMED_RULES,
  PERIOD_RECORDS,
  serverUnix,
  type PeriodRecord,
  type ShownPeriod,
  type Stage,
} from '../data/endgame/periods.ts';
import {
  addToTeam,
  conflicts,
  filledSlots,
  copyOf,
  removeFromTeam,
  setAsideStages,
  stagesWith,
  TEAM_SIZE,
  totalSlots,
  uses,
  withPaths,
  type Plan,
} from '../data/endgame/plan.ts';
import { loadPlan, pastPlanPeriods, savePlan } from '../data/endgame/planStore.ts';
import { rosterEntries, type RosterEntry, type RosterFilters } from '../data/endgame/roster.ts';
import { isUid, UID_HINT } from '../data/endgame/rosterImport.ts';
import { loadMarks, loadRoster, setMark } from '../data/endgame/rosterStore.ts';
import { unusedLightCones } from '../data/endgame/unusedCones.ts';
import { ensureAccount, getActiveAccount } from '../data/wishes/store.ts';
import type { Region } from '../types.ts';
import { button, el, fieldset, radio } from './dom.ts';
import { boardPane } from './boardPane.ts';
import { formatAbsolute } from './format.ts';
import { pastPlanPane } from './pastPlan.ts';
import { openRosterImportDialog } from './rosterImportDialog.ts';
import { stagesPane, teamPane, type ShownPlan } from './planPanes.ts';
import { createRosterFilters, renderRosterPane, type TeamPick } from './rosterPane.ts';
import { renderUidSwitcher } from './uidSwitcher.ts';
import { unusedConesPanel } from './unusedConesPanel.ts';

const PREVIEW = 'Preview, may change';
const DIFFICULTIES = [1, 2, 3, 4];
/** The only Difficulty with anything announced about it. */
const PLANNED_DIFFICULTY = 4;

const planKeyOf = (uid: string | null, period: number) => `${uid}:${period}`;

/** The label for a layout that may still change, or null. */
function layoutPreview(record: PeriodRecord | null): string | null {
  return record?.stages && record.confirmed?.stages ? null : PREVIEW;
}

/** What the player has picked on the tab, kept across redraws. */
export interface EndgameState {
  /** The period picked; null is the current one, which the tab opens on. */
  viewing: number | null;
  difficulty: number;
  filters: RosterFilters;
  /** The character picked up, waiting for a slot. */
  held: { uid: string; key: string } | null;
  /** Editing the Plan, or the view-only Board. */
  view: 'edit' | 'board';
  /** The pane a narrow screen shows. */
  pane: 'roster' | 'team' | 'stages';
  /** Plans the browser refused to store, by `uid:period`. */
  unsaved: Map<string, Plan>;
  /** The last removal from a Challenge team, until that Plan changes again.
   * `editedAt` is that edit, so a later one from a sync drops it. */
  undo: { planKey: string; key: string; before: Plan; message: string; editedAt: number } | null;
  /** The browser refused to store the last Hand mark. */
  markFailed: boolean;
  /** Unused Light Cones is open. */
  conesOpen: boolean;
}

export function createEndgameState(): EndgameState {
  return {
    viewing: null, difficulty: PLANNED_DIFFICULTY, filters: createRosterFilters(), held: null, view: 'edit', pane: 'roster',
    unsaved: new Map(), undo: null, markFailed: false, conesOpen: false,
  };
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
  const candidates = [
    find(key),
    next ? find(next) : undefined,
    container.querySelector<HTMLElement>('.endgame-account .uid-select'),
    // On a narrow screen the controls above may be in a pane that isn't shown.
    container.querySelector<HTMLElement>('.endgame-tabs [aria-pressed="true"]'),
  ];
  // A hidden control doesn't take focus, so try the next.
  for (const node of candidates) {
    node?.focus({ preventScroll: true });
    if (node && document.activeElement === node) return;
  }
}

/** The entry for a team character that neither the list nor the Roster has any more. */
function unknownEntry(key: string): RosterEntry {
  return {
    key, name: 'Unknown character', path: null, paths: [], element: null, rarity: 4, portrait: null,
    owned: false, imported: false, banned: false, trial: false, fortune: false, fairwind: false,
  };
}

function removalMessage(name: string, stages: string[]): string {
  const from = stages.length ? ` and stage${stages.length === 1 ? '' : 's'} ${stages.join(', ')}` : '';
  return `Removed ${name} from the Challenge team${from}.`;
}

function undoBar(message: string, key: string, onUndo: () => void): HTMLElement {
  const bar = el('div', 'endgame-undo');
  const text = el('span', '', message);
  text.setAttribute('role', 'status');
  const undo = button('Undo', 'uid-action', onUndo);
  undo.dataset.focusNext = `team:${key}`;
  bar.append(text, undo);
  return bar;
}

function unsavedAlert(what: string): HTMLElement {
  const alert = el('p', 'endgame-unsaved import-error', `This browser couldn't save your ${what}.`);
  alert.setAttribute('role', 'alert');
  return alert;
}

function countsLine(plan: Plan, layout: Stage[] | undefined, conflicts: Map<string, string[]>): string {
  const total = [...conflicts.values()].reduce((n, why) => n + why.length, 0);
  const found = total ? `⚠ ${total} Conflict${total === 1 ? '' : 's'}` : 'No Conflicts';
  return `Challenge team ${plan.team.length}/${TEAM_SIZE} · Slots ${filledSlots(plan, layout)}/${totalSlots(layout)} · ${found}`;
}

function paneTabs(state: EndgameState, plan: Plan, layout: Stage[] | undefined, edit: HTMLElement): HTMLElement {
  const nav = el('nav', 'endgame-tabs');
  nav.setAttribute('aria-label', 'Planner pane');
  const panes: [EndgameState['pane'], string][] = [
    ['roster', 'Roster'],
    ['team', `Challenge team ${plan.team.length}/${TEAM_SIZE}`],
    ['stages', `Stages ${filledSlots(plan, layout)}/${totalSlots(layout)}`],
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

function viewSwitch(state: EndgameState, onChange: () => void): HTMLElement {
  const group = el('div', 'endgame-views');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'View');
  for (const [view, label] of [['edit', 'Edit'], ['board', 'Board']] as const) {
    const node = button(label, 'endgame-show', () => {
      state.view = view;
      state.held = null;
      onChange();
    });
    node.setAttribute('aria-pressed', String(state.view === view));
    group.appendChild(node);
  }
  return group;
}

const STATUS = { running: 'Current', upcoming: 'Upcoming', ended: 'Ended' };

/** The current period, the next once it has a record, and past ones with a
 * Plan for this account, including one the browser has yet to store. */
function periodChoices(
  current: ShownPeriod,
  records: PeriodRecord[],
  uid: string | null,
  unsaved: ReadonlyMap<string, Plan>,
): ShownPeriod[] {
  const recordOf = (number: number) => records.find((r) => r.number === number) ?? null;
  const next = recordOf(current.number + 1);
  const past = new Set(uid ? pastPlanPeriods(uid, current.number) : []);
  for (const [key, plan] of unsaved) {
    const ended = plan.period < current.number && plan.team.length > 0;
    if (ended && key === planKeyOf(uid, plan.period)) past.add(plan.period);
  }
  return [
    current,
    ...(next ? [{ number: next.number, record: next, status: 'upcoming' as const }] : []),
    ...[...past]
      .sort((a, b) => b - a)
      .map((number) => ({ number, record: recordOf(number), status: 'ended' as const })),
  ];
}

function planPicker(
  choices: ShownPeriod[],
  shown: ShownPeriod,
  onPick: (number: number) => void,
): HTMLElement {
  const label = el('label', 'endgame-picker', 'Plan ');
  const select = el('select', 'endgame-select');
  select.setAttribute('aria-label', 'Plan');
  const current = choices[0].number;
  for (const { number } of choices) {
    const tag = number > current ? ' (next)' : number < current ? ' (past)' : '';
    const option = el('option', '', `Period ${number}${tag}`);
    option.value = String(number);
    select.appendChild(option);
  }
  select.value = String(shown.number);
  select.addEventListener('change', () => onPick(Number(select.value)));
  label.appendChild(select);
  return label;
}

/** Says which stages of the Plan the period's layout no longer has. */
function setAsideNote(plan: Plan, layout: Stage[] | undefined, entry: (key: string) => RosterEntry): HTMLElement | null {
  const stages = setAsideStages(plan, layout);
  if (!stages.length) return null;
  const list = stages.map(({ id, keys }) => `Stage ${id}: ${keys.map((key) => entry(key).name).join(', ')}.`);
  return el(
    'p',
    'endgame-setaside',
    `Set aside, as this period has no such stage (still saved, not counted as uses): ${list.join(' ')}`,
  );
}

function summaryBar(period: ShownPeriod, region: Region, picker: HTMLElement | null): HTMLElement {
  const summary = el('div', 'endgame-summary');
  if (picker) summary.appendChild(picker);
  summary.appendChild(el('strong', 'endgame-period', `Period ${period.number} · ${STATUS[period.status]}`));
  // Bans mean nothing once a period is over.
  if (period.status !== 'ended') summary.appendChild(el('span', 'endgame-bans', bansLine(period)));
  summary.appendChild(el('span', 'endgame-dates', datesLine(period, region)));
  return summary;
}

/** `current` is the period running or coming up in the player's region, and
 * `records` is where the next and past ones are looked up. `onChange` redraws
 * the tab after the account, its Roster or its Plan changes. */
export function renderEndgameView(
  current: ShownPeriod,
  region: Region,
  state: EndgameState,
  onChange: () => void = () => {},
  records: PeriodRecord[] = PERIOD_RECORDS,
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
  const choices = periodChoices(current, records, uid, state.unsaved);
  let period = choices.find((c) => c.number === state.viewing);
  if (!period) {
    period = current;
    state.viewing = null;
  }
  const { record } = period;
  const picker = choices.length > 1
    ? planPicker(choices, period, (number) => {
        state.viewing = number === current.number ? null : number;
        state.held = null;
        onChange();
      })
    : null;

  // A Plan the browser refused to store stays on screen until it is stored.
  const planKey = planKeyOf(uid, period.number);
  const unsaved = state.unsaved.get(planKey);
  let plan = uid ? (unsaved ?? loadPlan(uid, period.number)) : null;
  const marks = uid ? loadMarks(uid) : {};
  const entries = rosterEntries(roster?.characters ?? null, record, marks, plan?.paths);
  const byKey = new Map(entries.map((e) => [e.key, e]));
  const entry = (key: string) => byKey.get(key) ?? unknownEntry(key);

  // Only a period with a Plan can be picked once it has ended.
  if (period.status === 'ended') {
    state.held = null;
    state.undo = null;
    const bar = el('div', 'endgame-planbar');
    const switcher = renderUidSwitcher('hsr', onChange);
    if (switcher) {
      const account = el('div', 'endgame-account');
      account.appendChild(switcher);
      bar.appendChild(account);
    }
    const note = setAsideNote(plan!, record?.stages, entry);
    if (note) bar.appendChild(note);
    if (unsaved) bar.appendChild(unsavedAlert('Plan'));
    const pane = pastPlanPane(plan!, record?.stages, layoutPreview(record), entry, roster?.characters ?? []);
    view.append(modes, summaryBar(period, region, picker), bar, pane);
    return view;
  }
  const board = !!plan && state.view === 'board';
  // A Plan saved before Paths were kept gets them now, before an import can
  // change them. Not an edit, so its time stays. The Board stores nothing.
  if (plan && !unsaved && !board) {
    const pinned = withPaths(plan, entries);
    const { editedAt } = plan;
    if (pinned !== plan && savePlan(uid!, pinned, () => editedAt)) plan = pinned;
  }
  // Undo goes once another account or period is shown, or a sync replaces the Plan.
  if (state.undo && (state.undo.planKey !== planKey || (!unsaved && plan?.editedAt !== state.undo.editedAt))) {
    state.undo = null;
  }
  // A pick-up belongs to the account it was made on.
  if (state.held && (state.held.uid !== uid || !plan?.team.includes(state.held.key))) state.held = null;
  const held = state.held?.key ?? null;
  const change = (next: Plan) => {
    if (next === plan && !unsaved) return;
    const editedAt = Date.now();
    if (next !== plan) {
      const removed = plan!.team.find((key) => !next.team.includes(key));
      state.undo = removed
        ? {
            planKey,
            key: removed,
            before: plan!,
            editedAt,
            message: removalMessage(entry(removed).name, stagesWith(plan!, removed)),
          }
        : null;
    }
    if (state.held && !next.team.includes(state.held.key)) state.held = null;
    const pinned = withPaths(next, entries);
    if (savePlan(uid!, pinned, () => editedAt)) state.unsaved.delete(planKey);
    else state.unsaved.set(planKey, pinned);
    onChange();
  };
  const hold = (key: string | null) => {
    state.held = key ? { uid: uid!, key } : null;
    onChange();
  };
  const mark = (key: string, owned: boolean) => {
    state.markFailed = !setMark(uid!, key, owned);
    onChange();
  };
  const planned = state.difficulty === PLANNED_DIFFICULTY;
  const found = plan ? conflicts(plan, record, entries) : new Map<string, string[]>();

  const difficulty = fieldset('endgame-difficulty', 'Difficulty');
  for (const n of DIFFICULTIES) {
    difficulty.appendChild(
      radio('endgame-difficulty', String(n), String(n), n === state.difficulty, () => {
        state.difficulty = n;
        onChange();
      }),
    );
  }
  placeholder.hidden = planned;
  placeholder.textContent = planned ? '' : `No information is available yet for Difficulty ${state.difficulty}.`;
  const header = [modes, difficulty, summaryBar(period, region, picker), assumedNote()];
  if (plan) header.push(viewSwitch(state, onChange));

  const unusedCones = (shownPlan: Plan) =>
    unusedConesPanel(
      unusedLightCones(roster?.characters ?? null, record, marks, shownPlan),
      record,
      !!roster,
      state.conesOpen,
      (open) => (state.conesOpen = open),
    );
  /** The counts and what is wrong with storing or showing the Plan. */
  const planBar = (shown: ShownPlan) => {
    const bar = el('div', 'endgame-planbar');
    bar.appendChild(el('p', 'endgame-counts', countsLine(shown.plan, shown.layout, shown.conflicts)));
    const note = setAsideNote(shown.plan, shown.layout, entry);
    if (note) bar.appendChild(note);
    if (unsaved) bar.appendChild(unsavedAlert('Plan'));
    return bar;
  };

  if (plan && board) {
    const shown: ShownPlan = { plan, layout: record?.stages, entry, conflicts: found };
    const bar = planBar(shown);
    const account = el('div', 'endgame-account');
    account.appendChild(renderUidSwitcher('hsr', onChange, { switchOnly: true })!);
    bar.prepend(account);
    const pane = boardPane(shown, layoutPreview(record), unusedCones(plan));
    bar.hidden = pane.hidden = !planned;
    view.append(...header, bar, placeholder, pane);
    return view;
  }

  const edit = el('div', 'endgame-edit');
  // Nothing can be picked for a Difficulty there is no information about.
  const team: TeamPick | null = plan && planned ? {
    picked: (key) =>
      plan.team.includes(key)
        ? { uses: uses(plan, key, record?.stages), conflicts: found.get(key), copy: copyOf(plan, key, byKey.get(key)) }
        : null,
    toggle: (key) => change(plan.team.includes(key) ? removeFromTeam(plan, key) : addToTeam(plan, key)),
  } : null;
  edit.appendChild(renderRosterPane(uid, roster, entries, state.filters, team, onChange));

  const parts: HTMLElement[] = [];
  let bar: HTMLElement | null = null;
  let tabs: HTMLElement | null = null;
  if (plan) {
    const panes = {
      plan,
      layout: record?.stages,
      entry,
      mark,
      conflicts: found,
      held,
      hold,
      change,
    };
    bar = planBar(panes);
    if (state.markFailed) bar.appendChild(unsavedAlert('Hand mark'));
    const { undo } = state;
    if (undo) bar.appendChild(undoBar(undo.message, undo.key, () => change(undo.before)));
    tabs = paneTabs(state, plan, record?.stages, edit);
    const planTeam = teamPane(panes);
    planTeam.appendChild(unusedCones(plan));
    const stages = stagesPane(panes, layoutPreview(record));
    edit.append(planTeam, stages);
    parts.push(bar, planTeam, stages, tabs);
    if (panes.held) {
      view.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') hold(null);
      });
    }
  } else {
    edit.appendChild(startPanel(onChange));
  }

  for (const node of parts) node.hidden = !planned;
  // With nothing to plan there is one pane to see besides the message.
  edit.classList.toggle('unplanned', !planned || !plan);
  view.append(...header, ...(bar ? [bar] : []), placeholder, edit);
  if (tabs) view.appendChild(tabs);
  return view;
}
