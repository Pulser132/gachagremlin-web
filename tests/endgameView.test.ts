// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { PERIOD_RECORDS, type PeriodRecord, type ShownPeriod } from '../src/data/endgame/periods.ts';
import { ensureAccount } from '../src/data/wishes/store.ts';
import { formatAbsolute } from '../src/ui/format.ts';
import { createEndgameState, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';

function shown(record: PeriodRecord | null, extra: Partial<ShownPeriod> = {}): ShownPeriod {
  return { number: record?.number ?? 2, record, status: 'upcoming', ...extra };
}

function mount(period: ShownPeriod, state: EndgameState = createEndgameState()): HTMLElement {
  // Redraws in place after a change, as the app does.
  const view = renderEndgameView(period, 'America', state, () => {
    view.replaceChildren(...renderEndgameView(period, 'America', state).childNodes);
  });
  document.body.replaceChildren(view);
  return view;
}

const text = (view: HTMLElement, selector: string) => view.querySelector(selector)?.textContent ?? '';
const rows = (view: HTMLElement) => [...view.querySelectorAll<HTMLElement>('.endgame-stage')];
const radio = (view: HTMLElement, name: string, value: string) =>
  view.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!;

beforeEach(() => {
  document.body.replaceChildren();
  // The stages show only once there is an account to plan for.
  ensureAccount('hsr', '600000001');
});

describe('Endgame header', () => {
  it('shows period one with its bans as a Preview and its dates not announced', () => {
    const view = mount(shown(PERIOD_RECORDS[0]));
    expect(text(view, '.endgame-period')).toBe('Period 1 · Upcoming');
    expect(text(view, '.endgame-bans')).toBe('Banned: The Hunt, Imaginary · Preview, may change');
    expect(text(view, '.endgame-dates')).toBe('Starts: Not announced · Ends: Not announced');
  });

  it('shows announced dates, and drops the Preview label once a section is confirmed', () => {
    const view = mount(
      shown(
        { number: 3, start: '2027-01-10 04:00', bannedPaths: [], bannedElements: ['Fire'], confirmed: { bans: true } },
        { status: 'running' },
      ),
    );
    expect(text(view, '.endgame-period')).toBe('Period 3 · Current');
    expect(text(view, '.endgame-bans')).toBe('Banned: Fire');
    const start = formatAbsolute(Date.parse('2027-01-10T09:00Z') / 1000);
    expect(text(view, '.endgame-dates')).toBe(`Starts: ${start} · Ends: Not announced · Preview, may change`);
  });

  it('says bans are not announced when the record leaves them out', () => {
    const view = mount(shown({ number: 2 }));
    expect(text(view, '.endgame-bans')).toBe('Banned: Not announced');
  });

  it('says which half of the bans is not announced', () => {
    const view = mount(shown({ number: 2, bannedPaths: ['The Hunt'] }));
    expect(text(view, '.endgame-bans')).toBe('Banned: The Hunt, elements not announced · Preview, may change');
    const other = mount(shown({ number: 2, bannedElements: ['Ice'] }));
    expect(text(other, '.endgame-bans')).toBe('Banned: Ice, Paths not announced · Preview, may change');
  });

  it('says a period with no record has no details and its bans are not checked', () => {
    const view = mount(shown(null, { status: 'running' }));
    expect(text(view, '.endgame-bans')).toBe("Details not announced. Bans aren't being checked.");
    expect(text(view, '.endgame-dates')).toBe('Starts: Not announced · Ends: Not announced');
    expect(rows(view)).toHaveLength(12);
  });

  it('lists the four assumed rules in one expandable note', () => {
    const view = mount(shown(PERIOD_RECORDS[0]));
    expect(text(view, '.endgame-assumed summary')).toBe('Some rules are assumed until the mode is live');
    expect(view.querySelectorAll('.endgame-assumed li')).toHaveLength(4);
    expect(text(view, '.endgame-assumed li:last-child')).toContain("can't sit beside an owned or trial copy of itself");
  });
});

describe('Endgame stages', () => {
  it('shows 12 rows with weaknesses and bosses not announced', () => {
    const view = mount(shown(PERIOD_RECORDS[0]));
    expect(rows(view).map((r) => text(r, 'h3'))).toEqual(
      ['1', '2', '3', '4', '5', '6', '7A', '8', '9', '10', '11', '12'].map((id) => `Stage ${id}`),
    );
    expect(rows(view).map((r) => text(r, '.endgame-kind') === 'Normal')).toEqual(
      [true, true, false, true, false, true, false, false, false, false, false, false],
    );
    expect(text(rows(view)[0], '.endgame-weaknesses')).toBe('Weaknesses: not announced');
    expect(rows(view)[0].querySelector('.endgame-boss')).toBeNull();
    expect(text(rows(view)[2], '.endgame-boss')).toBe('Boss: not announced');
    expect(text(view, '.endgame-stages-label')).toBe('Preview, may change');
  });

  it('switches stage 7 between 7A and 7B and remembers the side', () => {
    const state = createEndgameState();
    const record: PeriodRecord = {
      number: 1,
      stages: [
        { id: '7A', kind: 'elite', boss: 'Left boss' },
        { id: '7B', kind: 'elite', weaknesses: ['Ice', 'Wind'] },
      ],
    };
    const view = mount(shown(record), state);
    expect(text(rows(view)[0], '.endgame-boss')).toBe('Boss: Left boss');

    radio(view, 'endgame-side-7', '7B').click();
    expect(text(rows(view)[0], 'h3')).toBe('Stage 7B');
    expect(text(rows(view)[0], '.endgame-boss')).toBe('Boss: not announced');
    expect(text(rows(view)[0], '.endgame-weaknesses')).toBe('Weaknesses: Ice, Wind');

    expect(text(mount(shown(record), state), 'h3.endgame-stage-name')).toBe('Stage 7B');
  });

  it('has no information yet for Difficulties 1 to 3', () => {
    const state = createEndgameState();
    const view = mount(shown(PERIOD_RECORDS[0]), state);
    const stages = () => view.querySelector<HTMLElement>('.endgame-stages')!;
    const placeholder = () => view.querySelector<HTMLElement>('.endgame-placeholder')!;
    expect([stages().hidden, placeholder().hidden]).toEqual([false, true]);

    radio(view, 'endgame-difficulty', '2').click();
    expect([stages().hidden, placeholder().hidden]).toEqual([true, false]);
    expect(placeholder().textContent).toBe('No information is available yet for Difficulty 2.');

    const again = mount(shown(PERIOD_RECORDS[0]), state);
    expect(radio(again, 'endgame-difficulty', '2').checked).toBe(true);
    expect(again.querySelector<HTMLElement>('.endgame-stages')!.hidden).toBe(true);
  });
});
