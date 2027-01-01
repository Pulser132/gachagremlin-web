import { describe, expect, it } from 'vitest';
import type { RosterCharacter } from '../src/data/endgame/rosterImport.ts';
import type { PeriodRecord, ShownPeriod } from '../src/data/endgame/periods.ts';
import { emptyPlan, type Plan } from '../src/data/endgame/plan.ts';
import { parsePlanText, parseRosterText, planText, refusedPeriod, rosterText } from '../src/data/endgame/sharing.ts';

const kafka: RosterCharacter = {
  id: 1005, level: 70, eidolon: 2, name: 'Kafka', path: 'Nihility', element: 'Lightning', rarity: 5,
  lightCone: { id: 23006, level: 80, superimposition: 3, name: 'Patience Is All You Need', rarity: 5 },
};

describe('a Roster copied as text', () => {
  it('comes back as it was, with Hand marks added and their build unknown', () => {
    const text = rosterText([kafka], { '1004': { owned: true, at: 5 }, '1003': { owned: false, at: 5 } });
    expect(parseRosterText(`\n ${text}\n`)).toEqual({
      ok: true,
      value: [
        kafka,
        {
          id: 1004, level: 0, eidolon: 0, name: 'Welt', path: 'Nihility', element: 'Imaginary', rarity: 5,
          lightCone: null, buildUnknown: true,
        },
      ],
    });
  });

  it('holds no level or Eidolon for a Hand-marked character', () => {
    const [marked] = JSON.parse(rosterText([], { '1004': { owned: true, at: 5 } })).characters;
    expect(Object.keys(marked).sort()).toEqual(['buildUnknown', 'element', 'id', 'name', 'path', 'rarity']);
  });

  it.each([
    ['', 'Paste'],
    ['hello', "isn't a Roster"],
    ['{"retcode":0,"data":{"avatar_list":[]}}', "isn't a Roster"],
    ['{"gachagremlin":"hsr-roster","version":1,"charac', 'incomplete or damaged'],
    ['{"gachagremlin":"hsr-roster","version":2,"characters":[]}', 'newer version'],
    ['{"gachagremlin":"hsr-roster","version":1,"characters":[{"id":"x"}]}', 'incomplete or damaged'],
    ['{"gachagremlin":"hsr-roster","version":1,"characters":[]}', 'no characters'],
  ])('refuses %j', (text, why) => {
    expect(parseRosterText(text)).toEqual({ ok: false, error: expect.stringContaining(why) });
  });
});

const plan: Plan = {
  ...emptyPlan(3),
  editedAt: 99,
  team: ['1005', 'trailblazer', 'march7th'],
  copies: { '1005': 'borrowed' },
  paths: { trailblazer: 'Harmony', march7th: 'The Hunt' },
  stages: { '1': ['1005', null, 'trailblazer', null], '7B': ['march7th', '1005', null, null] },
  sides: { '7': '7B' },
};

describe('a Plan copied as text', () => {
  it('comes back as it was, without its edit time', () => {
    expect(parsePlanText(planText(plan))).toEqual({ ok: true, value: { ...plan, editedAt: 0 } });
  });

  it('leaves out anything that is not a character, copy, Path or slot', () => {
    const text = JSON.stringify({
      gachagremlin: 'hsr-plan',
      version: 1,
      plan: {
        period: 1,
        team: ['1005', '__proto__', 7, '1005'],
        copies: { '1005': 'stolen' },
        paths: { march7th: 'Baking' },
        stages: { '1': ['1005', 'nobody', 3], nonsense: 'x' },
        sides: { '7': 4 },
      },
    });
    expect(parsePlanText(text)).toEqual({
      ok: true,
      value: { ...emptyPlan(1), team: ['1005'], stages: { '1': ['1005', null, null, null], nonsense: [null, null, null, null] } },
    });
  });

  it.each([
    [rosterText([kafka], {}), 'That is a Roster, not a Plan'],
    ['{"gachagremlin":"hsr-plan","version":1,"plan":{"period":0,"team":[]}}', 'incomplete or damaged'],
    ['{"gachagremlin":"hsr-plan","version":1}', 'incomplete or damaged'],
  ])('refuses %j', (text, why) => {
    expect(parsePlanText(text)).toEqual({ ok: false, error: expect.stringContaining(why) });
  });
});

describe('the periods a Plan can be brought in for', () => {
  const record = (number: number): PeriodRecord => ({ number });
  // Period 3 is counted: no record, but running.
  const current: ShownPeriod = { number: 3, record: null, status: 'running' };

  it('takes the current period, counted or not, and the next once it has a record', () => {
    expect(refusedPeriod(3, current, [record(1)])).toBeNull();
    expect(refusedPeriod(4, current, [record(4)])).toBeNull();
  });

  it('refuses ended periods', () => {
    expect(refusedPeriod(2, current, [record(2)])).toBe("Period 2 has ended, so its Plan can't be brought in.");
  });

  it('refuses numbers past the current and next recorded ones', () => {
    expect(refusedPeriod(4, current, [record(1)])).toContain('Period 4 is too far ahead');
    expect(refusedPeriod(5, current, [record(4), record(5)])).toContain('Period 5 is too far ahead');
  });
});
