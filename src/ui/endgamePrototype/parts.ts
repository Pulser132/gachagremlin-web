// PROTOTYPE (throwaway): small DOM pieces the layouts share. Layout itself is not shared.
import { CONES } from './data.ts';
import {
  banned, BANNED_ELEMENTS, BANNED_PATHS, charOf, conflicts, ELEMENTS, FAIRWIND, FORTUNE, iconUrl, owned, PATHS,
  sourceOf, TRIAL, ui, uses, type Plan, type Source, allKeys,
} from './model.ts';
import { FORMS } from './data.ts';

export function h(tag: string, attrs: Record<string, any> = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  if (tag === 'button' && !attrs.type) el.setAttribute('type', 'button');
  for (const kid of kids) if (kid || kid === '') el.append(kid as Node);
  return el;
}
export const btn = (label: string, onclick: () => void, cls = '', fk = label) =>
  h('button', { class: `eg-btn ${cls}`, onclick, 'data-fk': fk }, label);

export function portrait(name: string, kind: 'character' | 'lightcone' = 'character'): HTMLElement {
  const initials = name.split(/[\s•()]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('');
  const box = h('span', { class: 'eg-face' }, h('span', {}, initials));
  const img = h('img', { referrerpolicy: 'no-referrer', src: iconUrl(name, kind), alt: '', loading: 'lazy' }) as HTMLImageElement;
  img.onerror = () => img.remove();
  box.append(img);
  return box;
}

export function badges(k: string): HTMLElement {
  return h('span', { class: 'eg-badges' },
    TRIAL.has(k) && h('b', { class: 'trial', title: 'Trial character' }, 'T'),
    FORTUNE.has(k) && h('b', { class: 'fortune', title: 'Fortune Sailmate (buffed)' }, '★'),
    FAIRWIND.has(k) && h('b', { class: 'fairwind', title: 'Fairwind Sailmate (ignores bans)' }, '≋'));
}
export const pips = (p: Plan, k: string) =>
  h('span', { class: `eg-pips${uses(p, k) > 2 ? ' over' : ''}`, title: `${uses(p, k)} of 2 uses` },
    uses(p, k) > 2 ? `${uses(p, k)}/2` : '●'.repeat(uses(p, k)) + '○'.repeat(2 - uses(p, k)));

/** A character as a pressable tile. */
export function tile(p: Plan, k: string, opts: { onclick?: () => void; inTeam?: boolean; showUses?: boolean; fk?: string; small?: boolean; drag?: boolean } = {}) {
  const c = charOf(p, k);
  const why = conflicts(p, k);
  const src = sourceOf(p, k);
  const available = owned(p, k) || TRIAL.has(k) || src === 'borrowed';
  const ban = banned(p, k);
  const past = p.kind === 'past';
  const cls = ['eg-tile', `r${c.rarity}`, !past && !available && 'faded', !past && ban && 'banned',
    opts.inTeam && 'in', why.length && p.team.includes(k) && 'conflict', ui.held === k && 'held', opts.small && 'small'].filter(Boolean).join(' ');
  const label = [c.name, c.path, c.element, ban, !available && 'not owned', ...why].filter(Boolean).join(', ');
  return h('button', {
    class: cls, onclick: opts.onclick, 'aria-label': label, title: label, 'data-fk': opts.fk ?? `tile-${k}`,
    'aria-pressed': opts.inTeam != null ? String(opts.inTeam) : null,
    draggable: opts.drag ? 'true' : null,
    ondragstart: opts.drag ? (e: DragEvent) => e.dataTransfer!.setData('text/plain', k) : null,
  },
    portrait(c.icon), !past && badges(k),
    !past && ban && h('span', { class: 'eg-ban' }, 'Banned'),
    !past && src !== 'own' && p.team.includes(k) && h('span', { class: 'eg-src' }, src === 'trial' ? 'Trial copy' : 'Borrowed'),
    !opts.small && h('span', { class: 'eg-name' }, c.name),
    opts.showUses && pips(p, k));
}

export const filters = { q: '', path: '', element: '', show: 'all' as 'all' | 'owned' | 'usable' | 'banned' };
export function filterBar(): HTMLElement {
  const sel = (label: string, key: 'path' | 'element', opts: string[], bans: string[]) => {
    const s = h('select', { 'aria-label': label, 'data-fk': `f-${key}`, onchange: (e: Event) => { filters[key] = (e.target as HTMLSelectElement).value; ui.rerender(); } },
      h('option', { value: '' }, `All ${label}s`),
      ...opts.map((o) => h('option', { value: o }, bans.includes(o) ? `${o} (banned)` : o))) as HTMLSelectElement;
    s.value = filters[key];
    return s;
  };
  return h('div', { class: 'eg-filters' },
    h('input', { type: 'search', placeholder: 'Search name', value: filters.q, 'data-fk': 'f-q', oninput: (e: Event) => { filters.q = (e.target as HTMLInputElement).value; ui.rerender(); } }),
    sel('Path', 'path', PATHS, BANNED_PATHS), sel('element', 'element', ELEMENTS, BANNED_ELEMENTS),
    ...([['all', 'Everyone'], ['owned', 'Owned'], ['usable', 'Usable now'], ['banned', 'Banned']] as const).map(([v, label]) => btn(label, () => { filters.show = v; ui.rerender(); }, filters.show === v ? 'on' : '')));
}
export function filteredKeys(p: Plan): string[] {
  const rank = (k: string) => (banned(p, k) ? 3 : TRIAL.has(k) || owned(p, k) ? 0 : 2);
  return allKeys().filter((k) => {
    const c = charOf(p, k);
    if (filters.q && !c.name.toLowerCase().includes(filters.q.toLowerCase())) return false;
    if (filters.path && c.path !== filters.path) return false;
    if (filters.element && c.element !== filters.element) return false;
    if (filters.show === 'owned' && !owned(p, k)) return false;
    if (filters.show === 'usable' && rank(k) !== 0) return false;
    if (filters.show === 'banned' && !banned(p, k)) return false;
    return true;
  }).sort((a, b) => rank(a) - rank(b) || charOf(p, b).rarity - charOf(p, a).rarity || charOf(p, a).name.localeCompare(charOf(p, b).name));
}

/** Per-character choices: copy used, borrowed, Path, Hand mark. */
export function charOptions(p: Plan, k: string): HTMLElement {
  const c = charOf(p, k);
  const set = (s: Source) => { p.source[k] = s; if (!p.team.includes(k)) p.team.push(k); ui.rerender(); };
  const src = sourceOf(p, k);
  const forms = k === 'tb' || k === 'march' ? FORMS[k] : null;
  return h('div', { class: 'eg-options' },
    h('strong', {}, c.name), h('span', { class: 'muted' }, `${c.path} · ${c.element}`),
    ...conflicts(p, k).map((w) => h('span', { class: 'eg-warn' }, `⚠ ${w}`)),
    owned(p, k) && btn('My copy', () => set('own'), src === 'own' ? 'on' : ''),
    TRIAL.has(k) && btn('Trial copy', () => set('trial'), src === 'trial' ? 'on' : ''),
    btn('Borrow from a friend', () => set('borrowed'), src === 'borrowed' ? 'on' : ''),
    !owned(p, k) && btn('Mark as owned', () => { p.roster.set(k, null); delete p.source[k]; ui.rerender(); }),
    forms && h('span', { class: 'eg-forms' }, 'Path: ', ...forms.map((f) => btn(f.path, () => { p.paths[k as 'tb' | 'march'] = f.path; ui.rerender(); }, p.paths[k as 'tb' | 'march'] === f.path ? 'on' : ''))));
}

export function lightCones(p: Plan): HTMLElement {
  if (p.kind === 'past') return h('div', {});
  const held = allKeys().filter((k) => owned(p, k) && banned(p, k));
  const items = held.flatMap((k) => { const cone = p.roster.get(k)?.cone; const info = cone && CONES.find((x) => x.id === cone.id); return info ? [{ k, cone: cone!, info }] : []; });
  const unknown = held.filter((k) => p.roster.get(k) === null).map((k) => charOf(p, k).name);
  const groups = PATHS.map((path) => ({ path, list: items.filter((i) => i.info.path === path).sort((a, b) => b.info.rarity - a.info.rarity || b.cone.rank - a.cone.rank) })).filter((g) => g.list.length);
  return h('div', { class: 'eg-cones' },
    ...groups.map((g) => h('section', {},
      h('h4', {}, g.path),
      ...g.list.map((i) => h('div', { class: 'eg-cone' }, portrait(i.info.name, 'lightcone'),
        h('span', {}, `${i.info.name} · ${i.info.rarity}★ · S${i.cone.rank} · Lv ${i.cone.level}`, h('small', {}, `on ${charOf(p, i.k).name}`)))),
      h('div', { class: 'eg-takers' }, h('small', {}, 'Could go to:'),
        ...(p.team.filter((k) => !banned(p, k) && charOf(p, k).path === g.path).map((k) => tile(p, k, { small: true, fk: `taker-${k}` }))),
        !p.team.some((k) => !banned(p, k) && charOf(p, k).path === g.path) && h('em', {}, 'no one in the team')))),
    !items.length && h('p', {}, 'Nothing stuck on banned characters.'),
    unknown.length > 0 && h('p', { class: 'muted' }, `Light Cones unknown for: ${unknown.join(', ')}`));
}

export const coneCount = (p: Plan) => allKeys().filter((k) => banned(p, k) && p.roster.get(k)?.cone).length;

export const stageMeta = (s: string, elite: boolean) =>
  h('span', { class: 'eg-stagemeta' }, elite ? h('b', {}, 'Elite / boss') : 'Normal', h('small', {}, elite ? 'Boss: not announced · Weak: not announced' : 'Weak: not announced'), h('span', { hidden: true }, s));

export function openText(title: string, body: string, value: string, action: string) {
  const d = h('dialog', { class: 'eg-dialog' }) as HTMLDialogElement;
  d.append(h('h3', {}, title), h('p', {}, body), h('textarea', { rows: 6 }, value),
    h('div', {}, btn(action, () => d.close()), btn('Cancel', () => d.close())));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}
/** Copy and paste actions, which differ by the kind of plan. */
export function planActions(p: Plan): HTMLElement[] {
  if (p.kind === 'past') return [];
  return p.kind === 'custom'
    ? [btn('Copy plan to send back', () => openText('Send these teams to Kai', 'Kai pastes this into their own planner.', 'GG-PLAN·v1·period1·… (sample text)', 'Copy'))]
    : [
      btn('Copy my roster', () => openText('Share your roster', 'Someone can plan for you with this. No UID is included.', 'GG-ROSTER·v1·name=Me·… (sample text)', 'Copy')),
      btn('Paste teams', () => openText('Paste a plan made for you', 'You will see the teams before they replace your plan.', '', 'Preview')),
    ];
}
export const pasteRoster = () => openText('Plan for someone else', 'Paste the roster text they sent you. It stays on this device.', '', 'Start a Custom plan');
