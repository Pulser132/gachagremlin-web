// PROTOTYPE variant B, "Stage board": a view-only display of the plan built in the workbench.
import { activeStages, conflictList, filled, isElite, PLANS, ui, type Plan, type StageId } from './model.ts';
import { btn, coneCount, h, lightCones, planActions, stageMeta, tile } from './parts.ts';

const s = { cones: false };

export const name = 'Board';
export function render(): HTMLElement {
  const p = PLANS.find((x) => x.id === ui.plan)!;
  const past = p.kind === 'past';
  const bad = conflictList(p);
  return h('div', { class: 'vb' },
    h('div', { class: 'vb-plans', role: 'group', 'aria-label': 'Plans' },
      ...PLANS.map((x) => btn(`${x.kind === 'custom' ? '👥 ' : x.kind === 'past' ? '🔒 ' : ''}${x.label}`, () => { ui.plan = x.id; ui.rerender(); }, x.id === p.id ? 'on' : ''))),
    p.kind !== 'own' && h('p', { class: `eg-note ${p.kind}` }, past ? 'Ended period. Read-only.' : `Planning for ${p.who} from a Shared roster. Stays on this device.`),
    !past && h('div', { class: 'vb-tray' },
      h('div', { class: 'vb-trayhead' }, h('strong', {}, `Challenge team ${p.team.length}/24`), h('span', {}, `Slots ${filled(p)}/48`),
        bad.length > 0 && h('span', { class: 'eg-warn' }, `⚠ ${bad.length} conflicts`),
        h('span', { class: 'spacer' }), btn(`Unused Light Cones (${coneCount(p)})`, () => { s.cones = !s.cones; ui.rerender(); }, s.cones ? 'on' : '', 'board-cones'), ...planActions(p)),
      h('div', { class: 'vb-strip' }, ...p.team.map((k) => tile(p, k, { small: true, showUses: true, fk: `team-${k}` })))),
    !past && s.cones && lightCones(p),
    h('div', { class: 'vb-board' }, ...activeStages(p).map((id) => card(p, id))));
}

function card(p: Plan, id: StageId) {
  return h('article', { class: `vb-card ${isElite(id) ? 'elite' : ''}` },
    h('header', {}, h('h4', {}, `Stage ${id}`)),
    stageMeta(id, isElite(id)),
    h('div', { class: 'vb-slots' }, ...p.stages[id].map((k, i) => k ? tile(p, k, { fk: `s${id}-${i}` }) : h('span', { class: 'eg-empty', 'aria-label': 'Empty slot' }))));
}
