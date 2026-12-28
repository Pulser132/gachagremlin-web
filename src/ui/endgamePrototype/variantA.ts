// PROTOTYPE variant A, "Workbench": roster, team and stages side by side; one pane at a time on a phone.
import { activeStages, charOf, clearSlot, conflictList, filled, isElite, place, PLANS, removeFromTeam, stagesOf, toggleTeam, ui, type Plan, type StageId } from './model.ts';
import { btn, charOptions, coneCount, filterBar, filteredKeys, h, lightCones, pasteRoster, planActions, stageMeta, tile } from './parts.ts';

const s = { plan: 'mine', pane: 'roster', focus: null as string | null, cones: false };

export const name = 'Workbench: three columns';
export function render(): HTMLElement {
  const p = PLANS.find((x) => x.id === s.plan)!;
  const past = p.kind === 'past';
  const pick = h('select', { 'aria-label': 'Plan', 'data-fk': 'plan', onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v === 'new') pasteRoster(); else { s.plan = v; s.focus = ui.held = null; } ui.rerender(); } },
    h('optgroup', { label: 'Current' }, h('option', { value: 'mine' }, PLANS[0].label)),
    h('optgroup', { label: 'Custom plans (this device)' }, h('option', { value: 'kai' }, PLANS[1].label), h('option', { value: 'new' }, '+ Paste a roster…')),
    h('optgroup', { label: 'Past (read-only)' }, h('option', { value: 'past' }, PLANS[2].label))) as HTMLSelectElement;
  pick.value = s.plan;
  const n = conflictList(p).length;
  return h('div', { class: `va ${past ? 'past' : ''} pane-${s.pane}` },
    h('div', { class: 'va-bar' }, pick,
      !past && h('span', { class: 'eg-count' }, `Team ${p.team.length}/24`),
      h('span', { class: 'eg-count' }, `Slots ${filled(p)}/48`),
      !past && h('span', { class: n ? 'eg-warn' : 'muted' }, n ? `⚠ ${n} conflicts` : 'No conflicts'),
      h('span', { class: 'spacer' }), ...planActions(p)),
    p.kind !== 'own' && h('p', { class: `eg-note ${p.kind}` }, past ? 'Ended period. Read-only: who played which stage.' : `Custom plan from ${p.who}’s Shared roster. Stays on this device.`),
    ui.held && h('div', { class: 'eg-holding' }, `Placing ${charOf(p, ui.held).name}: choose a stage slot.`, btn('Cancel', () => { ui.held = null; ui.rerender(); })),
    h('div', { class: 'va-cols' },
      !past && h('section', { class: 'va-roster' }, h('h3', {}, 'Roster'), filterBar(),
        h('div', { class: 'eg-grid' }, ...filteredKeys(p).map((k) => tile(p, k, { inTeam: p.team.includes(k), onclick: () => { s.focus = k; toggleTeam(p, k); } })))),
      !past && team(p),
      stages(p)),
    !past && h('nav', { class: 'va-phonenav' }, ...(['roster', 'team', 'stages'] as const).map((v) =>
      btn(v === 'roster' ? 'Roster' : v === 'team' ? `Team ${p.team.length}/24` : `Stages ${filled(p)}/48`, () => { s.pane = v; ui.rerender(); }, s.pane === v ? 'on' : '', `pane-${v}`))));
}

function team(p: Plan) {
  return h('section', { class: 'va-team' }, h('h3', {}, 'Challenge team'),
    h('p', { class: 'muted' }, 'Pick a character, then a stage slot. Or drag.'),
    s.focus && p.team.includes(s.focus) && h('div', { class: 'va-focus' }, charOptions(p, s.focus), btn('Remove from team', () => removeFromTeam(p, s.focus!))),
    h('div', { class: 'eg-grid team' }, ...p.team.map((k) => tile(p, k, { showUses: true, drag: true, fk: `team-${k}`, onclick: () => { s.focus = k; ui.held = ui.held === k ? null : k; ui.rerender(); } })),
      ...Array.from({ length: Math.max(0, 24 - p.team.length) }, () => h('span', { class: 'eg-empty' }))),
    btn(`Unused Light Cones (${coneCount(p)})`, () => { s.cones = !s.cones; ui.rerender(); }, 'wide', 'cones'),
    s.cones && lightCones(p));
}

function stages(p: Plan) {
  const past = p.kind === 'past';
  return h('section', { class: 'va-stages' }, h('h3', {}, 'Stages'),
    ...activeStages(p).map((id: StageId) => h('div', { class: `va-row ${isElite(id) ? 'elite' : ''}` },
      h('span', { class: 'va-num' }, id),
      h('div', { class: 'va-slots' }, ...p.stages[id].map((k, i) => {
        const drop = past ? {} : { ondragover: (e: Event) => e.preventDefault(), ondrop: (e: DragEvent) => { e.preventDefault(); place(p, e.dataTransfer!.getData('text/plain'), id, i); } };
        const el = k
          ? tile(p, k, { small: true, fk: `s${id}-${i}`, onclick: past ? undefined : () => { if (ui.held) place(p, ui.held, id, i); else clearSlot(p, id, i); } })
          : h('button', { class: 'eg-slot', 'aria-label': `Stage ${id} slot ${i + 1}, empty`, 'data-fk': `s${id}-${i}`, onclick: () => ui.held && place(p, ui.held, id, i) }, '+');
        Object.entries(drop).forEach(([ev, fn]) => el.addEventListener(ev.slice(2), fn as EventListener));
        return el;
      })),
      h('div', { class: 'va-meta' }, stageMeta(id, isElite(id)),
        (id === '7A' || id === '7B') && !past && h('span', {}, ...(['7A', '7B'] as const).map((c) => btn(c, () => { p.choice = c; ui.rerender(); }, p.choice === c ? 'on' : '')))))),
    past && h('p', { class: 'muted' }, `${new Set(p.team.flatMap((k) => stagesOf(p, k).length ? [k] : [])).size} characters played.`));
}
