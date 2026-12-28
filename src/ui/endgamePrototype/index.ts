// PROTOTYPE (throwaway), issue #111: the workbench edits a plan and the board displays it, switched by ?variant=. In-memory only.
import './proto.css';
import { ui } from './model.ts';
import { btn, h } from './parts.ts';
import * as A from './variantA.ts';
import * as B from './variantB.ts';

const VARIANTS = { A, B };
type Key = keyof typeof VARIANTS;
let difficulty = 4;
let current: HTMLElement | null = null;

const variant = (): Key => { const v = new URLSearchParams(location.search).get('variant') as Key; return v in VARIANTS ? v : 'A'; };
function show(key: Key) {
  const url = new URL(location.href);
  url.searchParams.set('variant', key);
  history.replaceState(null, '', url);
  ui.held = null;
  ui.rerender();
}
addEventListener('keydown', (e) => {
  if (!current?.isConnected || (e.target as HTMLElement).matches('input,textarea,select,[contenteditable]')) return;
  if (e.key === 'Escape') { ui.held = null; ui.toast = null; ui.rerender(); }
});

export function renderEndgamePrototype(): HTMLElement {
  const root = h('div', { class: 'eg' });
  current = root;
  ui.rerender = () => {
    // keep focus and scroll positions across the full redraw
    const fk = (document.activeElement as HTMLElement | null)?.dataset?.fk;
    const scrolls = [...root.querySelectorAll<HTMLElement>('.va-cols > section, .vb-strip')].map((e) => [e.className, e.scrollTop, e.scrollLeft] as const);
    const y = scrollY;
    const v = VARIANTS[variant()];
    root.replaceChildren(
      h('div', { class: 'eg-head' },
        h('div', { class: 'eg-view', role: 'group', 'aria-label': 'View' }, ...(Object.keys(VARIANTS) as Key[]).map((k) => btn(VARIANTS[k].name, () => show(k), k === variant() ? 'on' : '', `view-${k}`))),
        h('div', { class: 'eg-modes' }, h('button', { class: 'eg-btn on' }, 'Isee’s Odyssey'), h('button', { class: 'eg-btn', disabled: true }, 'Memory of Chaos (later)')),
        h('div', { class: 'eg-diff' }, 'Difficulty ', ...[1, 2, 3, 4].map((d) => btn(String(d), () => { difficulty = d; ui.rerender(); }, difficulty === d ? 'on' : '', `diff-${d}`))),
        h('p', { class: 'eg-preview' }, 'Preview, may change · Bans: The Hunt, Imaginary · Dates: not announced')),
      difficulty < 4 ? h('p', { class: 'eg-placeholder' }, `Difficulty ${difficulty}: no information is available yet.`) : v.render(),
      ...(ui.toast ? [h('div', { class: 'eg-toast', role: 'status' }, ui.toast.text, ui.toast.undo ? btn('Undo', ui.toast.undo) : null, btn('✕', () => { ui.toast = null; ui.rerender(); }, '', 'toast-x'))] : []));
    for (const [cls, top, left] of scrolls) { const e = root.getElementsByClassName(cls)[0]; if (e) { e.scrollTop = top; e.scrollLeft = left; } }
    if (fk) root.querySelector<HTMLElement>(`[data-fk="${CSS.escape(fk)}"]`)?.focus({ preventScroll: true });
    scrollTo(0, y);
  };
  ui.rerender();
  return root;
}
