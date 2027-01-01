/** The Endgame tab's Challenge team and Stages panes. */
import type { Stage } from '../data/endgame/periods.ts';
import {
  addToTeam,
  chooseSide,
  choosePath,
  chosenSide,
  clearSlot,
  copyOf,
  moveSlot,
  place,
  removeFromTeam,
  setCopy,
  slotsOf,
  stagesByNumber,
  TEAM_SIZE,
  uses,
  type Copy,
  type Plan,
} from '../data/endgame/plan.ts';
import type { RosterEntry } from '../data/endgame/roster.ts';
import { button, el, fieldset, radio } from './dom.ts';
import { characterTile, draggable, dropTarget, type Dragged } from './endgameTile.ts';

/** What there is to show of a Plan. */
export interface ShownPlan {
  plan: Plan;
  /** The period's layout; undefined uses period one's. */
  layout: Stage[] | undefined;
  entry: (key: string) => RosterEntry;
  conflicts: Map<string, string[]>;
}

/** What both panes draw from and change. */
export interface PlanView extends ShownPlan {
  /** The character picked up, waiting for a slot. */
  held: string | null;
  hold: (key: string | null) => void;
  change: (next: Plan) => void;
  /** Makes or takes back a Hand mark; null on a Shared roster. */
  mark: ((key: string, owned: boolean) => void) | null;
}

export function toggle(label: string, pressed: boolean, onPress: () => void): HTMLButtonElement {
  const node = button(label, 'endgame-show', onPress);
  node.setAttribute('aria-pressed', String(pressed));
  return node;
}

export function group(className: string, label: string, buttons: HTMLElement[]): HTMLElement {
  const node = el('div', className);
  node.setAttribute('role', 'group');
  node.setAttribute('aria-label', label);
  node.append(...buttons);
  return node;
}

/** What can be done with the picked-up character. */
function holdingPanel(view: PlanView, held: string): HTMLElement {
  const { plan, entry, hold, change, mark } = view;
  const { name, owned, imported, trial, path, paths } = entry(held);
  const panel = el('div', 'endgame-holding');
  panel.appendChild(el('span', 'endgame-placing', `Placing ${name}: choose a stage slot.`));

  const copy = copyOf(plan, held, entry(held));
  const use = (next: Copy | null) => () => change(setCopy(plan, held, next));
  const copies: HTMLElement[] = [];
  if (owned || plan.copies[held] === 'own') copies.push(toggle('Your copy', copy === 'own', use('own')));
  if (trial || copy === 'trial') copies.push(toggle('Trial copy', copy === 'trial', use('trial')));
  const borrowed = copy === 'borrowed';
  copies.push(toggle('Borrow from a friend', borrowed, use(borrowed ? null : 'borrowed')));
  panel.appendChild(group('endgame-copies', `Copy of ${name}`, copies));

  if (paths.length > 1) {
    const choices = paths.map((p) => toggle(p, p === path, () => change(choosePath(plan, held, p))));
    panel.appendChild(group('endgame-paths', `Path of ${name}`, choices));
  }

  // A character the site doesn't know has nothing to mark.
  if (mark && !imported && paths.length) {
    const marking = button(owned ? 'Remove Hand mark' : 'Mark as owned', 'uid-action', () => mark(held, !owned));
    marking.dataset.focus = 'mark';
    panel.appendChild(marking);
  }

  const remove = button('Remove from Challenge team', 'uid-action uid-action-danger endgame-remove', () =>
    change(removeFromTeam(plan, held)),
  );
  const cancel = button('Cancel', 'uid-action', () => hold(null));
  // Both controls go away with the panel; say where the keyboard goes next.
  remove.dataset.focusNext = `roster:${held}`;
  cancel.dataset.focusNext = `team:${held}`;
  panel.append(remove, cancel);
  return panel;
}

export function teamPane(view: PlanView): HTMLElement {
  const { plan, layout, entry, conflicts, held, hold, change } = view;
  const pane = el('section', 'endgame-pane endgame-team');
  pane.append(el('h2', '', 'Challenge team'), el('p', 'endgame-hint', 'Pick a character, then a stage slot. Or drag.'));
  dropTarget(pane, ({ key }) => change(addToTeam(plan, key)));

  if (held) pane.appendChild(holdingPanel(view, held));

  const grid = el('ul', 'endgame-grid');
  for (const key of plan.team) {
    const tile = characterTile(entry(key), {
      onPress: () => hold(held === key ? null : key),
      pressed: held === key,
      focus: `team:${key}`,
      uses: uses(plan, key, layout),
      copy: copyOf(plan, key, entry(key)),
      conflicts: conflicts.get(key),
      showReasons: true,
    });
    draggable(tile, { key });
    const item = el('li');
    item.appendChild(tile);
    grid.appendChild(item);
  }
  for (let i = plan.team.length; i < TEAM_SIZE; i++) {
    const empty = el('li', 'endgame-empty');
    empty.setAttribute('aria-hidden', 'true');
    grid.appendChild(empty);
  }
  pane.appendChild(grid);
  return pane;
}

function slotButton(view: PlanView, stage: string, index: number): HTMLElement {
  const { plan, entry, conflicts, held, change } = view;
  const key = slotsOf(plan, stage)[index];
  const name = `Stage ${stage} slot ${index + 1}`;
  const focus = `slot:${stage}:${index}`;
  // Places whoever is picked up; otherwise empties the slot.
  const press = () => {
    if (held && held !== key) change(place(plan, held, stage, index));
    else if (key) change(clearSlot(plan, stage, index));
  };
  let node: HTMLElement;
  if (key) {
    node = characterTile(entry(key), {
      onPress: press,
      focus,
      prefix: name,
      copy: copyOf(plan, key, entry(key)),
      conflicts: conflicts.get(key),
    });
    draggable(node, { key, from: { stage, index } });
  } else {
    node = button('+', 'endgame-slot', press);
    node.setAttribute('aria-label', `${name}, empty`);
    node.dataset.focus = focus;
  }
  dropTarget(node, (dragged: Dragged) => {
    change(dragged.from ? moveSlot(plan, dragged.from, { stage, index }) : place(plan, dragged.key, stage, index));
  });
  return node;
}

/** A stage's kind, weaknesses and boss. */
export function stageInfo(stage: Stage): HTMLElement {
  const info = el('div', 'endgame-stage-info');
  info.append(
    el('span', 'endgame-kind', stage.kind === 'normal' ? 'Normal' : 'Elite or boss'),
    el('span', 'endgame-weaknesses', `Weaknesses: ${stage.weaknesses?.join(', ') ?? 'not announced'}`),
  );
  if (stage.kind === 'elite' || stage.boss) {
    info.appendChild(el('span', 'endgame-boss', `Boss: ${stage.boss ?? 'not announced'}`));
  }
  return info;
}

/** One row per stage number; a choice stage's sides share a row. */
function stageRow(view: PlanView, number: string, sides: Stage[]): HTMLElement {
  const stage = chosenSide(view.plan, number, sides);
  const row = el('li', 'endgame-stage');
  const slots = el('div', 'endgame-slots');
  for (let i = 0; i < slotsOf(view.plan, stage.id).length; i++) slots.appendChild(slotButton(view, stage.id, i));
  row.append(el('h3', 'endgame-stage-name', `Stage ${stage.id}`), stageInfo(stage));

  if (sides.length > 1) {
    const choice = fieldset('endgame-sides', `Stage ${number} side`);
    for (const side of sides) {
      choice.appendChild(
        radio(`endgame-side-${number}`, side.id, side.id, side === stage, () =>
          view.change(chooseSide(view.plan, number, side.id)),
        ),
      );
    }
    row.appendChild(choice);
  }
  row.appendChild(slots);
  return row;
}

/** `preview` is the label for a layout that may still change, or null. */
export function stagesPane(view: PlanView, preview: string | null): HTMLElement {
  const pane = el('section', 'endgame-pane endgame-stages');
  pane.appendChild(el('h2', '', 'Stages'));
  if (preview) pane.appendChild(el('p', 'endgame-stages-label', preview));
  const list = el('ol', 'endgame-stage-list');
  for (const [number, sides] of stagesByNumber(view.layout)) list.appendChild(stageRow(view, number, sides));
  pane.appendChild(list);
  return pane;
}
