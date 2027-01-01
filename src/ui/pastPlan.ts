/** An ended period's Plan: read-only, and only who played which stage. */
import type { Stage } from '../data/endgame/periods.ts';
import { chosenSide, copyOf, slotsOf, stagesByNumber, type Plan } from '../data/endgame/plan.ts';
import type { RosterEntry } from '../data/endgame/roster.ts';
import type { RosterCharacter } from '../data/endgame/rosterImport.ts';
import { coneLine, importedForm } from '../data/endgame/unusedCones.ts';
import { el } from './dom.ts';
import { face } from './endgameTile.ts';

/** With the Eidolon and Light Cone they have now; a loan has neither. */
function build(plan: Plan, entry: RosterEntry, imported: readonly RosterCharacter[]): string {
  const copy = copyOf(plan, entry.key, entry);
  if (copy === 'trial') return 'Trial copy';
  if (copy === 'borrowed') return 'Borrowed';
  const match = importedForm(entry, imported);
  if (!match) return 'Build unknown';
  return `E${match.eidolon} · ${match.lightCone ? coneLine(match.lightCone) : 'no Light Cone'}`;
}

function player(plan: Plan, entry: RosterEntry, imported: readonly RosterCharacter[]): HTMLElement {
  const item = el('li', `endgame-player rarity-${entry.rarity}`);
  item.append(face(entry), el('span', 'endgame-name', entry.name), el('span', 'endgame-build', build(plan, entry, imported)));
  return item;
}

export function pastPlanPane(
  plan: Plan,
  layout: Stage[] | undefined,
  preview: string | null,
  entry: (key: string) => RosterEntry,
  imported: readonly RosterCharacter[],
): HTMLElement {
  const pane = el('section', 'endgame-pane endgame-stages');
  pane.appendChild(el('h2', '', 'Stages'));
  if (preview) pane.appendChild(el('p', 'endgame-stages-label', preview));
  const list = el('ol', 'endgame-stage-list');
  for (const [number, sides] of stagesByNumber(layout)) {
    const { id } = chosenSide(plan, number, sides);
    const row = el('li', 'endgame-stage');
    const players = el('ul', 'endgame-slots');
    for (const key of slotsOf(plan, id)) {
      players.appendChild(key ? player(plan, entry(key), imported) : el('li', 'endgame-player', 'Empty'));
    }
    row.append(el('h3', 'endgame-stage-name', `Stage ${id}`), players);
    list.appendChild(row);
  }
  pane.appendChild(list);
  return pane;
}
