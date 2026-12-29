// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { PERIOD_RECORDS, type PeriodRecord } from '../src/data/endgame/periods.ts';
import {
  addToTeam,
  choosePath,
  conflicts,
  emptyPlan,
  place,
  removeFromTeam,
  setCopy,
  stagesWith,
  withPaths,
  type Plan,
} from '../src/data/endgame/plan.ts';
import { rosterEntries } from '../src/data/endgame/roster.ts';
import type { RosterCharacter } from '../src/data/endgame/rosterImport.ts';
import { clearRoster, loadMarks, loadRoster, saveRoster, setMark } from '../src/data/endgame/rosterStore.ts';
import { deleteAccount } from '../src/data/wishes/store.ts';

const UID = '600000001';
const RECORD = PERIOD_RECORDS[0];
const KAFKA = '1005';
const WELT = '1004';
const PHAINON = '1408'; // trial
const character = (id: number): RosterCharacter => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 5, lightCone: null,
});
const team = (...keys: string[]) => keys.reduce(addToTeam, emptyPlan(1));
const entriesFor = (plan: Plan, owned: number[] = [], record: PeriodRecord | null = RECORD) =>
  rosterEntries(owned.map(character), record, loadMarks(UID), plan.paths);
const found = (plan: Plan, owned: number[] = [], record: PeriodRecord | null = RECORD) =>
  conflicts(plan, record, entriesFor(plan, owned, record));
const entry = (name: string, ...args: Parameters<typeof rosterEntries>) =>
  rosterEntries(...args).find((e) => e.name === name)!;

beforeEach(() => localStorage.clear());

describe('Hand marks', () => {
  it('are timestamped, and can be taken back', () => {
    setMark(UID, KAFKA, true, () => 5);
    expect(loadMarks(UID)).toEqual({ [KAFKA]: { owned: true, at: 5 } });
    expect(entry('Kafka', null, RECORD, loadMarks(UID))).toMatchObject({ owned: true, imported: false });
    setMark(UID, KAFKA, false, () => 6);
    expect(loadMarks(UID)).toEqual({ [KAFKA]: { owned: false, at: 6 } });
    expect(entry('Kafka', null, RECORD, loadMarks(UID)).owned).toBe(false);
  });

  it('survive a new import', () => {
    setMark(UID, KAFKA, true);
    saveRoster(UID, [character(1004)]);
    saveRoster(UID, [character(1102)]);
    const marks = loadMarks(UID);
    const roster = loadRoster(UID)!.characters;
    expect(entry('Kafka', roster, RECORD, marks).owned).toBe(true);
    expect(entry('Seele', roster, RECORD, marks)).toMatchObject({ owned: true, imported: true });
    expect(entry('Welt', roster, RECORD, marks).owned).toBe(false);
  });

  it('become timestamped unmarks when the Roster is cleared', () => {
    saveRoster(UID, [character(1004)]);
    setMark(UID, KAFKA, true, () => 1);
    setMark(UID, WELT, false, () => 2);
    clearRoster(UID, () => 9);
    expect(loadRoster(UID)).toBeNull();
    expect(loadMarks(UID)).toEqual({ [KAFKA]: { owned: false, at: 9 }, [WELT]: { owned: false, at: 2 } });
  });

  it('go with the account', () => {
    setMark(UID, KAFKA, true);
    deleteAccount('hsr', UID);
    expect(loadMarks(UID)).toEqual({});
  });

  it('start Trailblazer from the original Path', () => {
    setMark(UID, 'trailblazer', true);
    expect(entry('Trailblazer', null, RECORD, loadMarks(UID))).toMatchObject({ owned: true, path: 'Destruction' });
  });
});

describe('Path of Trailblazer and March 7th', () => {
  it('offers every Path, and takes the one the Plan has', () => {
    const march = entry('March 7th', null, RECORD);
    expect(march.paths).toEqual(['Preservation', 'The Hunt']);
    expect(entry('Kafka', null, RECORD).paths).toEqual(['Nihility']);
    const plan = choosePath(team('march7th'), 'march7th', 'The Hunt');
    expect(entry('March 7th', null, RECORD, {}, plan.paths)).toMatchObject({
      path: 'The Hunt',
      element: 'Imaginary',
      banned: true,
      portrait: 'March 7th (The Hunt)',
    });
  });

  it('is saved with the Plan, so a later import does not change it', () => {
    const picked = team('trailblazer', KAFKA);
    const plan = withPaths(picked, entriesFor(picked, [8006], null));
    expect(plan.paths).toEqual({ trailblazer: 'Harmony' });
    // With no import, the original.
    expect(withPaths(picked, entriesFor(picked)).paths).toEqual({ trailblazer: 'Destruction' });
    expect(withPaths(plan, entriesFor(plan, [8008], null))).toBe(plan);
    expect(removeFromTeam(plan, 'trailblazer').paths).toEqual({});
  });
});

describe('copies', () => {
  it("uses the player's copy of an owned trial character unless they choose the trial one", () => {
    const plan = team(PHAINON);
    expect(found(plan, [Number(PHAINON)]).size).toBe(0);
    expect(found(setCopy(plan, PHAINON, 'trial'), [Number(PHAINON)]).size).toBe(0);
    expect(found(plan).size).toBe(0); // unowned: the trial copy
    expect(found(setCopy(team(KAFKA), KAFKA, 'own')).get(KAFKA)).toEqual(['Not owned, on trial or borrowed']);
  });

  it('lets anyone be borrowed, owned or not, but only one', () => {
    let plan = setCopy(team(KAFKA, '1003'), KAFKA, 'borrowed');
    expect(found(plan, [1003]).size).toBe(0);
    plan = setCopy(plan, '1003', 'borrowed');
    expect(found(plan, [1003]).get('1003')).toContain('Only one borrowed character');
    expect(setCopy(plan, KAFKA, null).copies).toEqual({ '1003': 'borrowed' });
  });

  it('says which Conflicts rest on an assumed rule', () => {
    const borrowed = setCopy(team(WELT), WELT, 'borrowed');
    expect(found(borrowed).get(WELT)).toEqual(['Imaginary is banned (assumed rule)']);
    expect(found(team(WELT), [1004]).get(WELT)).toEqual(['Imaginary is banned']);
    const march = choosePath(team('march7th'), 'march7th', 'The Hunt');
    expect(found(march, [1001]).get('march7th')).toEqual(['The Hunt is banned (assumed rule)']);

    let thrice = setCopy(team(KAFKA), KAFKA, 'borrowed');
    for (const stage of ['1', '2', '3']) thrice = place(thrice, KAFKA, stage, 0);
    expect(found(thrice).get(KAFKA)).toEqual(['Used 3 times (limit 2) (assumed rule)']);
  });

  it('counts a third use by Trailblazer or March 7th as resting on an assumption', () => {
    let plan = team('march7th');
    for (const stage of ['1', '2', '3']) plan = place(plan, 'march7th', stage, 0);
    expect(found(plan, [1001]).get('march7th')).toEqual(['Used 3 times (limit 2) (assumed rule)']);
  });

  it('does not say a trial character is not on trial when their chosen copy is missing', () => {
    expect(found(setCopy(team(PHAINON), PHAINON, 'own')).get(PHAINON)).toEqual(['Your copy is not owned']);
  });

  it('flags being over 24 as assumed only when a loan is what tips it', () => {
    const fillers = Array.from({ length: 23 }, (_, i) => `x${i}`);
    const limit = (plan: Plan) => found(plan).get(KAFKA)!.find((why) => why.startsWith('Over'));
    expect(limit(team(PHAINON, ...fillers, KAFKA))).toBe('Over the 24-character limit (assumed rule)');
    expect(limit(team('y', ...fillers, KAFKA))).toBe('Over the 24-character limit');
  });
});

describe('removal', () => {
  it('names the stages the character was on, both sides of a choice included', () => {
    let plan = team(KAFKA);
    for (const stage of ['12', '7B', '1', '7A']) plan = place(plan, KAFKA, stage, 0);
    expect(stagesWith(plan, KAFKA)).toEqual(['1', '7A', '7B', '12']);
    expect(stagesWith(removeFromTeam(plan, KAFKA), KAFKA)).toEqual([]);
  });
});
