// PROTOTYPE variant C, "Steps": plan list first, then Team, Stages (a character × stage matrix) and Review.
import { activeStages, charOf, conflictList, conflicts, filled, isElite, place, PLANS, removeFromTeam, toggleTeam, ui, uses, type Plan, type StageId } from './model.ts';
import { btn, charOptions, coneCount, filterBar, filteredKeys, h, lightCones, pasteRoster, pips, planActions, portrait, stageMeta, tile } from './parts.ts';

const s = { plan: null as string | null, step: 'team' as 'team' | 'stages' | 'review', focus: null as string | null, stage: 0 };

export const name = 'Steps + matrix';
export function render(): HTMLElement {
  if (!s.plan) return home();
  const p = PLANS.find((x) => x.id === s.plan)!;
  const past = p.kind === 'past';
  const bad = conflictList(p).length;
  const step = past ? 'stages' : s.step;
  return h('div', { class: 'vc' },
    h('div', { class: 'vc-crumb' }, btn('← All plans', () => { s.plan = null; ui.rerender(); }), h('h3', {}, p.label), past && h('span', {}, '🔒 Read-only'), p.kind === 'custom' && h('span', { class: 'eg-note custom' }, 'Shared roster · this device only')),
    !past && h('ol', { class: 'vc-steps' }, ...([['team', `1 · Team ${p.team.length}/24`], ['stages', `2 · Stages ${filled(p)}/48`], ['review', `3 · Review${bad ? ` ⚠ ${bad}` : ''}`]] as const)
      .map(([id, label]) => h('li', {}, btn(label, () => { s.step = id; ui.rerender(); }, step === id ? 'on' : '', `step-${id}`)))),
    step === 'team' ? teamStep(p) : step === 'stages' ? stageStep(p) : review(p),
    !past && step !== 'review' && btn('Next →', () => { s.step = step === 'team' ? 'stages' : 'review'; ui.rerender(); scrollTo(0, 0); }, 'wide primary', 'next'));
}

function home() {
  const card = (p: Plan, note: string) => h('button', { class: `vc-card ${p.kind}`, 'data-fk': `plan-${p.id}`, onclick: () => { s.plan = p.id; s.step = 'team'; ui.rerender(); } },
    h('strong', {}, p.label), h('span', {}, note), h('small', {}, p.kind === 'past' ? 'Read-only' : `Team ${p.team.length}/24 · Slots ${filled(p)}/48 · ${conflictList(p).length} conflicts`));
  return h('div', { class: 'vc' },
    h('h3', {}, 'This period'), card(PLANS[0], 'Preview, may change'),
    h('h3', {}, 'For friends'), card(PLANS[1], 'Built from a Shared roster, kept on this device'), btn('+ Paste a friend’s roster', pasteRoster),
    h('h3', {}, 'Past'), card(PLANS[2], 'Who played which stage'));
}

function teamStep(p: Plan) {
  return h('div', {},
    h('div', { class: 'vc-meter' }, ...Array.from({ length: 24 }, (_, i) => h('i', { class: i < p.team.length ? 'on' : '' }))),
    s.focus && h('div', { class: 'vc-focus' }, charOptions(p, s.focus)),
    filterBar(),
    h('div', { class: 'eg-grid big' }, ...filteredKeys(p).map((k) => tile(p, k, { inTeam: p.team.includes(k), onclick: () => { s.focus = k; toggleTeam(p, k); } }))));
}

function stageStep(p: Plan) {
  const ids = activeStages(p);
  const past = p.kind === 'past';
  const toggle = (k: string, id: StageId) => {
    const at = p.stages[id].indexOf(k);
    if (at >= 0) { p.stages[id][at] = null; ui.rerender(); return; }
    const free = p.stages[id].indexOf(null);
    if (free < 0) { ui.toast = { text: `Stage ${id} already has four` }; ui.rerender(); return; }
    place(p, k, id, free);
  };
  const choice = !past && h('span', { class: 'vc-choice' }, 'Stage 7: ', ...(['7A', '7B'] as const).map((c) => btn(c, () => { p.choice = c; ui.rerender(); }, p.choice === c ? 'on' : '')));
  if (past) {
    return h('div', { class: 'vc-past' }, ...ids.map((id) => h('div', {}, h('b', {}, `Stage ${id}`), ...p.stages[id].map((k) => k ? tile(p, k, { small: true, fk: `p${id}-${k}` }) : h('span', { class: 'eg-empty' })))));
  }
  const id = ids[Math.min(s.stage, ids.length - 1)];
  const move = (d: number) => { s.stage = (s.stage + d + ids.length) % ids.length; ui.rerender(); };
  return h('div', {}, choice,
    h('div', { class: 'vc-matrix' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Team'), ...ids.map((x) => {
        const n = p.stages[x].filter(Boolean).length;
        return h('th', { class: isElite(x) ? 'elite' : '', title: isElite(x) ? 'Elite / boss · weakness not announced' : 'Weakness not announced' }, x, h('small', {}, `${n}/4`));
      }))),
      h('tbody', {}, ...p.team.map((k) => h('tr', { class: conflicts(p, k).length ? 'conflict' : '' },
        h('th', {}, portrait(charOf(p, k).icon), h('span', {}, charOf(p, k).name, pips(p, k))),
        ...ids.map((x) => h('td', {}, h('button', { class: `vc-cell ${p.stages[x].includes(k) ? 'on' : ''}`, 'aria-pressed': String(p.stages[x].includes(k)), 'aria-label': `${charOf(p, k).name} on stage ${x}`, 'data-fk': `m-${k}-${x}`, onclick: () => toggle(k, x) }, p.stages[x].includes(k) ? '✓' : '')))))))),
    h('div', { class: 'vc-one' },
      h('div', { class: 'vc-pager' }, btn('‹', () => move(-1), '', 'prev'), h('div', {}, h('strong', {}, `Stage ${id}`), stageMeta(id, isElite(id))), btn('›', () => move(1), '', 'nxt')),
      h('div', { class: 'vc-slots' }, ...p.stages[id].map((k) => k ? tile(p, k, { small: true, fk: `one-${k}`, onclick: () => toggle(k, id) }) : h('span', { class: 'eg-empty' }))),
      h('div', { class: 'eg-grid' }, ...[...p.team].sort((a, b) => uses(p, a) - uses(p, b)).map((k) => tile(p, k, { showUses: true, inTeam: p.stages[id].includes(k), fk: `pick-${k}`, onclick: () => toggle(k, id) })))));
}

function review(p: Plan) {
  const bad = conflictList(p);
  return h('div', { class: 'vc-review' },
    h('section', {}, h('h4', {}, `Conflicts (${bad.length})`),
      ...bad.map((c) => h('div', { class: 'vc-conflict' }, h('span', {}, `${charOf(p, c.key).name}: ${c.why}`), btn('Remove', () => removeFromTeam(p, c.key), '', `rm-${c.key}`))),
      !bad.length && h('p', {}, 'None.')),
    h('section', {}, h('h4', {}, `Unused Light Cones (${coneCount(p)})`), lightCones(p)),
    h('section', {}, h('h4', {}, 'Share'), ...planActions(p)));
}
