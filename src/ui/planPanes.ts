/** The Endgame tab's Challenge team and Stages panes. */
import type { Stage } from '../data/endgame/periods.ts';
import {
  addToTeam,
  chooseSide,
  chosenSide,
  clearSlot,
  moveSlot,
  place,
  removeFromTeam,
  slotsOf,
  stagesByNumber,
  TEAM_SIZE,
  uses,
  type Plan,
} from '../data/endgame/plan.ts';
import type { RosterEntry } from '../data/endgame/roster.ts';
import { button, el } from './dom.ts';
import { characterTile, draggable, dropTarget, type Dragged } from './endgameTile.ts';

/** What both panes draw from and change. */
export interface PlanView {
  plan: Plan;
  /** The period's layout; undefined uses period one's. */
  layout: Stage[] | undefined;
  entry: (key: string) => RosterEntry;
  conflicts: Map<string, string[]>;
  /** The character picked up, waiting for a slot. */
  held: string | null;
  hold: (key: string | null) => void;
  change: (next: Plan) => void;
}

export function teamPane({ plan, layout, entry, conflicts, held, hold, change }: PlanView): HTMLElement {
  const pane = el('section', 'endgame-pane endgame-team');
  pane.append(el('h2', '', 'Challenge team'), el('p', 'endgame-hint', 'Pick a character, then a stage slot. Or drag.'));
  dropTarget(pane, ({ key }) => change(addToTeam(plan, key)));

  if (held) {
    const panel = el('div', 'endgame-holding');
    const remove = button('Remove from team', 'uid-action uid-action-danger endgame-remove', () => {
      hold(null);
      change(removeFromTeam(plan, held));
    });
    const cancel = button('Cancel', 'uid-action', () => hold(null));
    // Both controls go away with the panel; say where the keyboard goes next.
    remove.dataset.focusNext = `roster:${held}`;
    cancel.dataset.focusNext = `team:${held}`;
    panel.append(el('span', '', `Placing ${entry(held).name}: choose a stage slot.`), remove, cancel);
    pane.appendChild(panel);
  }

  const grid = el('ul', 'endgame-grid');
  for (const key of plan.team) {
    const tile = characterTile(entry(key), {
      onPress: () => hold(held === key ? null : key),
      pressed: held === key,
      focus: `team:${key}`,
      uses: uses(plan, key, layout),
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
    node = characterTile(entry(key), { onPress: press, focus, prefix: name, conflicts: conflicts.get(key) });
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

/** One row per stage number; a choice stage's sides share a row. */
function stageRow(view: PlanView, number: string, sides: Stage[]): HTMLElement {
  const stage = chosenSide(view.plan, number, sides);
  const row = el('li', 'endgame-stage');
  const info = el('div', 'endgame-stage-info');
  info.append(
    el('span', 'endgame-kind', stage.kind === 'normal' ? 'Normal' : 'Elite or boss'),
    el('span', 'endgame-weaknesses', `Weaknesses: ${stage.weaknesses?.join(', ') ?? 'not announced'}`),
  );
  if (stage.kind === 'elite' || stage.boss) {
    info.appendChild(el('span', 'endgame-boss', `Boss: ${stage.boss ?? 'not announced'}`));
  }
  const slots = el('div', 'endgame-slots');
  for (let i = 0; i < slotsOf(view.plan, stage.id).length; i++) slots.appendChild(slotButton(view, stage.id, i));
  row.append(el('h3', 'endgame-stage-name', `Stage ${stage.id}`), info);

  if (sides.length > 1) {
    const choice = el('fieldset', 'endgame-sides');
    choice.appendChild(el('legend', '', `Stage ${number} side`));
    for (const side of sides) {
      const label = el('label', 'endgame-option');
      const input = el('input');
      input.type = 'radio';
      input.name = `endgame-side-${number}`;
      input.value = side.id;
      input.checked = side === stage;
      input.addEventListener('change', () => view.change(chooseSide(view.plan, number, side.id)));
      label.append(input, el('span', '', side.id));
      choice.appendChild(label);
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
