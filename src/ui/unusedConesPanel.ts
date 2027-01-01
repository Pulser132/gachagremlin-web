/** The Unused Light Cones section, which opens under the Challenge team. */
import type { PeriodRecord } from '../data/endgame/periods.ts';
import type { ConeGroup, UnusedCones } from '../data/endgame/unusedCones.ts';
import { el } from './dom.ts';

function list(className: string, lines: string[]): HTMLElement {
  const node = el('ul', className);
  for (const line of lines) node.appendChild(el('li', '', line));
  return node;
}

function groupNodes({ path, cones, takers }: ConeGroup): HTMLElement[] {
  const nodes = [
    el('h3', '', path ?? 'Path unknown'),
    list(
      'endgame-cone-list',
      cones.map((c) => `${c.name} · ${c.rarity}★ · S${c.superimposition} · Lv. ${c.level} · on ${c.holder}`),
    ),
  ];
  // With no Path there is no telling who could take one.
  if (!path) return nodes;
  if (!takers.length) return [...nodes, el('p', 'endgame-hint', `No usable character in the Challenge team is ${path}.`)];
  return [
    ...nodes,
    el('p', 'endgame-hint', 'In the Challenge team:'),
    list('endgame-cone-takers', takers.map((t) => `${t.name}: ${t.holds}`)),
  ];
}

function body(cones: UnusedCones, record: PeriodRecord | null, imported: boolean, roster: string): HTMLElement[] {
  if (!record?.bannedPaths && !record?.bannedElements) {
    return [el('p', '', "Bans aren't being checked for this period, so no Light Cones can be listed.")];
  }
  const nodes = cones.groups.flatMap(groupNodes);
  if (!imported) nodes.push(el('p', '', 'Import your Roster to see which Light Cones are on banned characters.'));
  else if (!nodes.length) nodes.push(el('p', '', `No Light Cones in ${roster} are on banned characters.`));
  if (cones.unknown.length) nodes.push(el('p', '', `Light Cones unknown for: ${cones.unknown.join(', ')}`));
  return nodes;
}

/** `onToggle` hears the player open or close it, so that a redraw can keep it.
 * `roster` names where the Light Cones were read from. */
export function unusedConesPanel(
  cones: UnusedCones,
  record: PeriodRecord | null,
  imported: boolean,
  open: boolean,
  onToggle: (open: boolean) => void,
  roster = 'your import',
): HTMLElement {
  const details = el('details', 'endgame-cones');
  details.open = open;
  details.addEventListener('toggle', () => onToggle(details.open));
  details.append(el('summary', '', 'Unused Light Cones'), ...body(cones, record, imported, roster));
  return details;
}
