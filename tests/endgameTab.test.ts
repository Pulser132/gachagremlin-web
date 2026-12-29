// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mountApp } from '../src/ui/app.ts';

function mount(prefs: Record<string, string> = {}): HTMLElement {
  for (const [key, value] of Object.entries(prefs)) localStorage.setItem(`gachagremlin:${key}`, value);
  const root = document.createElement('div');
  document.body.replaceChildren(root);
  mountApp(root);
  return root;
}

const button = (root: HTMLElement, label: string) =>
  [...root.querySelectorAll('button')].find((b) => b.textContent === label)!;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
});

describe('Endgame tab', () => {
  it('is offered for Star Rail only', () => {
    const root = mount({ selectedGame: 'genshin' });
    expect(button(root, 'Endgame').hidden).toBe(true);
    button(root, 'Honkai: Star Rail').click();
    expect(button(root, 'Endgame').hidden).toBe(false);
    button(root, 'Zenless Zone Zero').click();
    expect(button(root, 'Endgame').hidden).toBe(true);
  });

  it('opens on the period for the server region without fetching the wiki', () => {
    const root = mount({ selectedGame: 'hsr', selectedView: 'endgame' });
    expect(root.querySelector('.endgame-period')?.textContent).toBe('Period 1 · Upcoming');
    expect(root.querySelector<HTMLElement>('.region-picker')!.hidden).toBe(false);
    expect(root.querySelector<HTMLElement>('.refresh-button')!.hidden).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('falls back to Events when another game is picked', () => {
    const root = mount({ selectedGame: 'hsr', selectedView: 'endgame' });
    button(root, 'Genshin Impact').click();
    expect(root.querySelector('.endgame')).toBeNull();
    expect(button(root, 'Events').getAttribute('aria-selected')).toBe('true');
  });
});
