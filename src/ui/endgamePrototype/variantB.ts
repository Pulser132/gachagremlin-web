// PROTOTYPE variant B, "Stage board": stages are the page; tapping a slot opens a picker drawer.
import { activeStages, charOf, clearSlot, conflictList, filled, isElite, place, PLANS, removeFromTeam, toggleTeam, ui, uses, type Plan, type StageId } from './model.ts';
import { btn, charOptions, coneCount, filterBar, filteredKeys, h, lightCones, pasteRoster, planActions, stageMeta, tile } from './parts.ts';

const s = { plan: 'mine', drawer: null as null | 'slot' | 'team' | 'cones', stage: '1' as StageId, slot: 0, focus: null as string | null };
const open = (d: typeof s.drawer) => { s.drawer = d; s.focus = null; ui.rerender(); };

export const name = 'Stage board + drawer';
export function render(): HTMLElement {
  const p = PLANS.find((x) => x.id === s.plan)!;
  const past = p.kind === 'past';
  const bad = conflictList(p);
  return h('div', { class: `vb ${s.drawer ? 'open' : ''}` },
    h('div', { class: 'vb-plans', role: 'group', 'aria-label': 'Plans' },
      ...PLANS.map((x) => btn(`${x.kind === 'custom' ? '👥 ' : x.kind === 'past' ? '🔒 ' : ''}${x.label}`, () => { s.plan = x.id; s.drawer = null; ui.rerender(); }, x.id === p.id ? 'on' : '')),
      btn('+ Plan for a friend', pasteRoster)),
    p.kind !== 'own' && h('p', { class: `eg-note ${p.kind}` }, past ? 'Ended period. Read-only.' : `Planning for ${p.who} from a Shared roster. Stays on this device.`),
    !past && h('div', { class: 'vb-tray' },
      h('div', { class: 'vb-trayhead' }, h('strong', {}, `Challenge team ${p.team.length}/24`), h('span', {}, `Slots ${filled(p)}/48`),
        bad.length > 0 && h('span', { class: 'eg-warn' }, `⚠ ${bad.length} conflicts`),
        h('span', { class: 'spacer' }), btn('Edit team', () => open('team')), btn(`Unused Light Cones (${coneCount(p)})`, () => open('cones'), '', 'cones'), ...planActions(p)),
      h('div', { class: 'vb-strip' }, ...p.team.map((k) => tile(p, k, { small: true, showUses: true, drag: true, fk: `team-${k}`, onclick: () => { s.drawer = 'team'; s.focus = k; ui.rerender(); } })))),
    h('div', { class: 'vb-board' }, ...activeStages(p).map((id) => card(p, id))),
    s.drawer && !past && drawer(p));
}

function card(p: Plan, id: StageId) {
  const past = p.kind === 'past';
  return h('article', { class: `vb-card ${isElite(id) ? 'elite' : ''}` },
    h('header', {}, h('h4', {}, `Stage ${id}`),
      (id === '7A' || id === '7B') && !past && h('span', {}, ...(['7A', '7B'] as const).map((c) => btn(c, () => { p.choice = c; ui.rerender(); }, p.choice === c ? 'on' : '')))),
    stageMeta(id, isElite(id)),
    h('div', { class: 'vb-slots' }, ...p.stages[id].map((k, i) => {
      const go = () => { s.stage = id; s.slot = i; open('slot'); };
      const el = k ? tile(p, k, { fk: `s${id}-${i}`, onclick: past ? undefined : go })
        : h('button', { class: 'eg-slot', 'aria-label': `Stage ${id} slot ${i + 1}, empty`, 'data-fk': `s${id}-${i}`, onclick: go }, '+');
      if (!past) {
        el.addEventListener('dragover', (e) => e.preventDefault());
        el.addEventListener('drop', (e) => { e.preventDefault(); place(p, e.dataTransfer!.getData('text/plain'), id, i); });
      }
      return el;
    })));
}

function drawer(p: Plan) {
  const slot = s.drawer === 'slot';
  const current = slot ? p.stages[s.stage][s.slot] : null;
  const choose = (k: string) => {
    if (!slot) { s.focus = k; toggleTeam(p, k); return; }
    place(p, k, s.stage, s.slot);
    const next = p.stages[s.stage].indexOf(null);
    if (next < 0) s.drawer = null; else s.slot = next;
    ui.rerender();
  };
  const title = slot ? `Stage ${s.stage}, slot ${s.slot + 1}` : s.drawer === 'team' ? `Challenge team ${p.team.length}/24` : 'Unused Light Cones';
  return h('aside', { class: 'vb-drawer', 'aria-label': title },
    h('header', {}, h('h3', {}, title), btn('Done', () => open(null), '', 'drawer-done')),
    s.drawer === 'cones' ? lightCones(p) : h('div', {},
      current && h('div', {}, charOptions(p, current), btn('Clear slot', () => clearSlot(p, s.stage, s.slot))),
      !slot && s.focus && h('div', {}, charOptions(p, s.focus), p.team.includes(s.focus) && btn('Remove from team', () => removeFromTeam(p, s.focus!))),
      slot && h('h4', {}, 'From your team'),
      slot && h('div', { class: 'eg-grid' }, ...p.team.filter((k) => !p.stages[s.stage].includes(k)).sort((a, b) => uses(p, a) - uses(p, b) || charOf(p, a).name.localeCompare(charOf(p, b).name))
        .map((k) => tile(p, k, { showUses: true, fk: `pick-${k}`, onclick: () => choose(k) }))),
      h('h4', {}, slot ? 'Add from roster' : 'Tap to add or remove'),
      filterBar(),
      h('div', { class: 'eg-grid' }, ...filteredKeys(p).filter((k) => !slot || !p.team.includes(k)).map((k) => tile(p, k, { inTeam: slot ? undefined : p.team.includes(k), onclick: () => choose(k) })))));
}
