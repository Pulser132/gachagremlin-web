/** The Star Rail Endgame tab: its header, the Roster pane and Isee's Odyssey's
 * stage rows, or a start panel in their place when there is no account. */
import { ASSUMED_RULES, DEFAULT_STAGES, serverUnix, type ShownPeriod, type Stage } from '../data/endgame/periods.ts';
import type { RosterFilters } from '../data/endgame/roster.ts';
import { isUid, UID_HINT } from '../data/endgame/rosterImport.ts';
import { loadRoster } from '../data/endgame/rosterStore.ts';
import { ensureAccount, getActiveAccount } from '../data/wishes/store.ts';
import type { Region } from '../types.ts';
import { button, el } from './dom.ts';
import { formatAbsolute } from './format.ts';
import { openRosterImportDialog } from './rosterImportDialog.ts';
import { createRosterFilters, renderRosterPane } from './rosterPane.ts';

const PREVIEW = 'Preview, may change';
const DIFFICULTIES = [1, 2, 3, 4];
/** The only Difficulty with anything announced about it. */
const PLANNED_DIFFICULTY = 4;

/** What the player has picked on the tab, kept across redraws. */
export interface EndgameState {
  difficulty: number;
  /** Chosen side per choice stage, e.g. { "7": "7B" }. */
  sides: Record<string, string>;
  filters: RosterFilters;
}

export function createEndgameState(): EndgameState {
  return { difficulty: PLANNED_DIFFICULTY, sides: {}, filters: createRosterFilters() };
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

/** One row per stage number; a choice stage's sides share a row. */
function stageRow(number: string, sides: Stage[], state: EndgameState): HTMLElement {
  const row = el('li', 'endgame-stage');
  const name = el('h3', 'endgame-stage-name');
  const info = el('div', 'endgame-stage-info');
  const show = (stage: Stage) => {
    name.textContent = `Stage ${stage.id}`;
    info.replaceChildren(
      el('span', 'endgame-kind', stage.kind === 'normal' ? 'Normal' : 'Elite or boss'),
      el('span', 'endgame-weaknesses', `Weaknesses: ${stage.weaknesses?.join(', ') ?? 'not announced'}`),
    );
    if (stage.kind === 'elite' || stage.boss) {
      info.appendChild(el('span', 'endgame-boss', `Boss: ${stage.boss ?? 'not announced'}`));
    }
  };

  const chosen = sides.find((s) => s.id === state.sides[number]) ?? sides[0];
  show(chosen);
  row.append(name, info);

  if (sides.length > 1) {
    const choice = group('endgame-sides', `Stage ${number} side`);
    for (const side of sides) {
      choice.appendChild(
        radio(`endgame-side-${number}`, side.id, side.id, side === chosen, () => {
          state.sides[number] = side.id;
          show(side);
        }),
      );
    }
    row.appendChild(choice);
  }
  return row;
}

function stagesSection({ record }: ShownPeriod, state: EndgameState): HTMLElement {
  const section = el('section', 'endgame-stages');
  section.appendChild(el('h2', '', 'Stages'));
  if (!record?.stages || !record.confirmed?.stages) section.appendChild(el('p', 'endgame-stages-label', PREVIEW));

  const byNumber = new Map<string, Stage[]>();
  for (const stage of record?.stages ?? DEFAULT_STAGES) {
    const number = String(parseInt(stage.id, 10));
    byNumber.set(number, [...(byNumber.get(number) ?? []), stage]);
  }
  const list = el('ol', 'endgame-stage-list');
  for (const [number, sides] of byNumber) list.appendChild(stageRow(number, sides, state));
  section.appendChild(list);
  return section;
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
  const input = node as HTMLInputElement;
  const label = node.getAttribute('aria-label') ?? (node.tagName === 'INPUT' ? `${input.name}=${input.value}` : node.textContent);
  return `${node.tagName} ${label}`;
}

/** Runs `draw`, which replaces the tab inside `container`, then puts the
 * keyboard back on the same control, or on the account switcher if it's gone. */
export function redrawKeepingFocus(container: HTMLElement, draw: () => void): void {
  const focused = document.activeElement;
  const key = focused && container.querySelector('.endgame')?.contains(focused) ? focusKey(focused) : null;
  draw();
  if (!key) return;
  const controls = [...container.querySelectorAll<HTMLButtonElement>('button, input, select, summary')];
  const same = controls.find((node) => !node.disabled && focusKey(node) === key);
  (same ?? container.querySelector<HTMLElement>('.endgame-account .uid-select'))?.focus();
}

/** `onChange` redraws the tab after the account or its Roster changes. */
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
  const stages = uid ? stagesSection(period, state) : null;
  const start = uid ? null : startPanel(onChange);
  const showDifficulty = () => {
    const planned = state.difficulty === PLANNED_DIFFICULTY;
    if (stages) stages.hidden = !planned;
    placeholder.hidden = planned;
    placeholder.textContent = planned ? '' : `No information is available yet for Difficulty ${state.difficulty}.`;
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

  const roster = renderRosterPane(uid, uid ? loadRoster(uid) : null, period.record, state.filters, onChange);
  const main = el('div', 'endgame-main');
  main.append(placeholder, (stages ?? start)!);
  const edit = el('div', 'endgame-edit');
  edit.append(roster, main);
  view.append(modes, difficulty, summary, assumedNote(), edit);
  return view;
}
