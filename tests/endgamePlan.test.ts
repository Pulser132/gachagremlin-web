import { describe, expect, it } from 'vitest';
import { PERIOD_RECORDS, type PeriodRecord } from '../src/data/endgame/periods.ts';
import {
  addToTeam,
  chooseSide,
  clearSlot,
  conflicts,
  emptyPlan,
  filledSlots,
  place,
  removeFromTeam,
  uses,
  type Plan,
} from '../src/data/endgame/plan.ts';
import { rosterEntries } from '../src/data/endgame/roster.ts';
import type { RosterCharacter } from '../src/data/endgame/rosterImport.ts';

const RECORD = PERIOD_RECORDS[0];
// Kafka, Sushang (The Hunt), Welt (Imaginary), Boothill (The Hunt, Fairwind), Phainon (trial)
const KAFKA = '1005';
const SUSHANG = '1206';
const WELT = '1004';
const BOOTHILL = '1315';
const PHAINON = '1408';

const character = (id: number): RosterCharacter => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 5, lightCone: null,
});

function found(plan: Plan, owned: string[], record: PeriodRecord | null = RECORD) {
  return conflicts(plan, record, rosterEntries(owned.map((id) => character(Number(id))), record));
}

const team = (...keys: string[]) => keys.reduce(addToTeam, emptyPlan(1));

describe('bans and Fairwind', () => {
  it('flags a banned Path and a banned element, but not a Fairwind Sailmate', () => {
    const plan = team(SUSHANG, WELT, BOOTHILL, KAFKA);
    expect(found(plan, [SUSHANG, WELT, BOOTHILL, KAFKA])).toEqual(
      new Map([
        [SUSHANG, ['The Hunt is banned']],
        [WELT, ['Imaginary is banned']],
      ]),
    );
  });

  it('flags no bans for a period with no record', () => {
    expect(found(team(SUSHANG), [SUSHANG], null)).toEqual(new Map());
  });
});

describe('the Challenge team and stages', () => {
  it('does not treat an unfinished plan as a Conflict', () => {
    const plan = place(team(KAFKA), KAFKA, '1', 0);
    expect(found(plan, [KAFKA])).toEqual(new Map());
    expect(filledSlots(plan)).toBe(1);
  });

  it('puts a placed character in the team', () => {
    expect(place(emptyPlan(1), KAFKA, '2', 3).team).toEqual([KAFKA]);
  });

  it('counts uses on the chosen side only, and keeps the other side', () => {
    let plan = place(place(emptyPlan(1), KAFKA, '1', 0), KAFKA, '7A', 0);
    expect(uses(plan, KAFKA)).toBe(2);
    plan = chooseSide(plan, '7', '7B');
    expect(uses(plan, KAFKA)).toBe(1);
    expect(filledSlots(plan)).toBe(1);
    plan = place(place(plan, KAFKA, '7B', 0), KAFKA, '2', 0);
    expect(uses(plan, KAFKA)).toBe(3);
    expect(uses(chooseSide(plan, '7', '7A'), KAFKA)).toBe(3);
    expect(chooseSide(plan, '7', '7A').stages['7B'][0]).toBe(KAFKA);
  });

  it('clears a slot', () => {
    const plan = clearSlot(place(emptyPlan(1), KAFKA, '1', 0), '1', 0);
    expect(uses(plan, KAFKA)).toBe(0);
    expect(plan.team).toEqual([KAFKA]);
  });

  it('clears a removed character from every stage, both sides included', () => {
    const plan = removeFromTeam(place(place(emptyPlan(1), KAFKA, '1', 0), KAFKA, '7B', 2), KAFKA);
    expect(plan.team).toEqual([]);
    expect(Object.values(plan.stages).flat().filter(Boolean)).toEqual([]);
  });
});

describe('each Conflict', () => {
  it('flags a character that is not owned, on trial or borrowed', () => {
    expect(found(team(KAFKA, PHAINON), [])).toEqual(new Map([[KAFKA, ['Not owned, on trial or borrowed']]]));
    const borrowed: Plan = { ...team(KAFKA), copies: { [KAFKA]: 'borrowed' } };
    expect(found(borrowed, [])).toEqual(new Map());
    // A trial copy the period no longer lends.
    const stale: Plan = { ...team(KAFKA), copies: { [KAFKA]: 'trial' } };
    expect(found(stale, [KAFKA]).get(KAFKA)).toEqual(['Not owned, on trial or borrowed']);
  });

  it('flags the 25th character', () => {
    const keys = Array.from({ length: 25 }, (_, i) => String(9100 + i));
    const result = found(team(...keys), keys, null);
    expect([...result]).toEqual([['9124', ['Over the 24-character limit']]]);
  });

  it('flags a third use', () => {
    let plan = emptyPlan(1);
    for (const stage of ['1', '2', '3']) plan = place(plan, KAFKA, stage, 0);
    expect(found(plan, [KAFKA]).get(KAFKA)).toEqual(['Used 3 times (limit 2)']);
  });

  it('flags twice on one stage', () => {
    const plan = place(place(emptyPlan(1), KAFKA, '3', 0), KAFKA, '3', 1);
    expect(found(plan, [KAFKA]).get(KAFKA)).toEqual(['Twice on stage 3']);
  });

  it('flags a second borrowed character', () => {
    const plan: Plan = { ...team(KAFKA, WELT), copies: { [KAFKA]: 'borrowed', [WELT]: 'borrowed' } };
    expect(found(plan, [], null)).toEqual(new Map([[WELT, ['Only one borrowed character']]]));
  });

  it('flags a team character the Roster no longer knows', () => {
    expect(found(team('9999'), []).get('9999')).toEqual(['Not owned, on trial or borrowed']);
  });
});
