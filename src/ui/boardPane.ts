/** The Endgame tab's Board: the Plan view-only, as a team strip and a card per
 * stage. Nothing here can be pressed or dragged. */
import { chosenSide, copyOf, slotsOf, stagesByNumber, uses } from '../data/endgame/plan.ts';
import type { Stage } from '../data/endgame/periods.ts';
import { el } from './dom.ts';
import { characterTile } from './endgameTile.ts';
import { stageInfo, type ShownPlan } from './planPanes.ts';

function teamStrip({ plan, layout, entry, conflicts }: ShownPlan): HTMLElement {
  const strip = el('ul', 'endgame-grid endgame-strip');
  strip.setAttribute('aria-label', 'Challenge team');
  for (const key of plan.team) {
    const item = el('li');
    item.appendChild(
      characterTile(entry(key), {
        uses: uses(plan, key, layout),
        copy: copyOf(plan, key, entry(key)),
        conflicts: conflicts.get(key),
        showReasons: true,
      }),
    );
    strip.appendChild(item);
  }
  return strip;
}

function slot({ plan, entry, conflicts }: ShownPlan, stage: string, index: number): HTMLElement {
  const key = slotsOf(plan, stage)[index];
  const name = `Stage ${stage} slot ${index + 1}`;
  const item = el('li');
  if (key) {
    const copy = copyOf(plan, key, entry(key));
    item.appendChild(characterTile(entry(key), { prefix: name, copy, conflicts: conflicts.get(key) }));
  } else {
    const empty = el('div', 'endgame-empty');
    empty.setAttribute('role', 'img');
    empty.setAttribute('aria-label', `${name}: empty`);
    item.appendChild(empty);
  }
  return item;
}

function stageCard(view: ShownPlan, number: string, sides: Stage[]): HTMLElement {
  const stage = chosenSide(view.plan, number, sides);
  const card = el('li', 'endgame-stage');
  const slots = el('ul', 'endgame-slots');
  for (let i = 0; i < slotsOf(view.plan, stage.id).length; i++) slots.appendChild(slot(view, stage.id, i));
  card.append(el('h3', 'endgame-stage-name', `Stage ${stage.id}`), stageInfo(stage), slots);
  return card;
}

/** `preview` is the label for a layout that may still change, or null, and
 * `unusedCones` the section that goes under the team. */
export function boardPane(view: ShownPlan, preview: string | null, unusedCones: HTMLElement): HTMLElement {
  const board = el('section', 'endgame-board endgame-stages');
  board.append(el('h2', '', 'Challenge team'), teamStrip(view), unusedCones, el('h2', '', 'Stages'));
  if (preview) board.appendChild(el('p', 'endgame-stages-label', preview));
  const list = el('ol', 'endgame-stage-list');
  for (const [number, sides] of stagesByNumber(view.layout)) list.appendChild(stageCard(view, number, sides));
  board.appendChild(list);
  return board;
}
