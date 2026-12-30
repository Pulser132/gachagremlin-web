// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { PERIOD_RECORDS } from '../src/data/endgame/periods.ts';
import { emptyPlan, type Plan } from '../src/data/endgame/plan.ts';
import type { RosterCharacter, RosterLightCone } from '../src/data/endgame/rosterImport.ts';
import { ensureAccount } from '../src/data/wishes/store.ts';
import { unusedLightCones } from '../src/data/endgame/unusedCones.ts';
import { saveRoster, setMark } from '../src/data/endgame/rosterStore.ts';
import type { ShownPeriod } from '../src/data/endgame/periods.ts';
import { createEndgameState, renderEndgameView, type EndgameState } from '../src/ui/endgameView.ts';

// Period one bans Imaginary and The Hunt.
const RECORD = PERIOD_RECORDS[0];

const cone = (id: number, superimposition = 1, level = 80, name = '', rarity = 3): RosterLightCone => ({
  id, superimposition, level, name, rarity,
});
const character = (id: number, lightCone: RosterLightCone | null = null): RosterCharacter => ({
  id, level: 80, eidolon: 0, name: '', path: null, element: null, rarity: 4, lightCone,
});
const team = (...keys: string[]): Plan => ({ ...emptyPlan(1), team: keys });

const found = (imported: RosterCharacter[] | null, plan = team(), marks = {}) =>
  unusedLightCones(imported, RECORD, marks, plan);

describe('Unused Light Cones', () => {
  it("groups those on banned characters by the Light Cone's Path", () => {
    const { groups } = found([
      character(1206, cone(20000)), // Sushang: Arrows, The Hunt
      character(1004, cone(20002)), // Welt, a Nihility character holding a Destruction one
      character(1005, cone(23004)), // Kafka isn't banned
      character(1002), // Dan Heng holds nothing
    ]);
    expect(groups.map((g) => [g.path, g.cones.map((c) => [c.name, c.holder])])).toEqual([
      ['Destruction', [['Collapsing Sky', 'Welt']]],
      ['The Hunt', [['Arrows', 'Sushang']]],
    ]);
  });

  it('sorts by rarity then Superimposition, keeping duplicates', () => {
    const { groups } = found([
      character(1206, cone(20000, 2, 40)),
      character(1002, cone(20000, 5, 60)),
      character(1224, cone(23001, 1, 70)),
      character(1004, cone(20000, 2, 40)),
    ]);
    expect(groups[0].cones.map((c) => [c.rarity, c.superimposition, c.level, c.holder])).toEqual([
      [5, 1, 70, 'March 7th'],
      [3, 5, 60, 'Dan Heng'],
      [3, 2, 40, 'Sushang'],
      [3, 2, 40, 'Welt'],
    ]);
  });

  it("files a Light Cone the list doesn't have under an unknown Path, last", () => {
    const { groups } = found([
      character(1206, cone(99999, 3, 20, 'Cône inconnu', 4)),
      character(1002, cone(20000)),
    ]);
    expect(groups.map((g) => g.path)).toEqual(['The Hunt', null]);
    expect(groups[1].cones).toEqual([
      { name: 'Cône inconnu', rarity: 4, superimposition: 3, level: 20, holder: 'Sushang' },
    ]);
    expect(groups[1].takers).toEqual([]);
  });

  it('never lists a Fairwind Sailmate', () => {
    // Boothill is Physical and The Hunt, but Fairwind this period.
    expect(found([character(1315, cone(23001))]).groups).toEqual([]);
  });

  it('judges March 7th by the imported Path, whatever the Plan says', () => {
    const plan = { ...team('march7th'), paths: { march7th: 'Preservation' as const } };
    expect(found([character(1224, cone(20000))], plan).groups).toHaveLength(1);
    expect(found([character(1001, cone(20003))], plan).groups).toEqual([]);
  });

  it('shows who in the Challenge team could take each Path, and what they hold', () => {
    const { groups } = found(
      [character(1206, cone(20002)), character(1008, cone(23002, 2, 70)), character(1004, cone(20004))],
      // Arlan and the unowned Trailblazer are Destruction.
      team('1008', 'trailblazer'),
    );
    expect(groups.map((g) => [g.path, g.takers])).toEqual([
      ['Destruction', [
        { name: 'Arlan', holds: 'Something Irreplaceable S2, Lv. 70' },
        { name: 'Trailblazer', holds: 'not owned' },
      ]],
      ['Nihility', []],
    ]);
  });

  it("leaves a Banned character out of the takers, and doesn't guess a loan's Light Cone", () => {
    const plan = { ...team('1206', '1005', '1004'), copies: { '1005': 'borrowed' as const } };
    const { groups } = found([character(1002, cone(20000)), character(1206), character(1005, cone(23004))], plan);
    expect(groups[0].takers).toEqual([]);
    const nihility = found([character(1004, cone(20004)), character(1005, cone(23004))], plan).groups[0];
    expect(nihility.takers).toEqual([{ name: 'Kafka', holds: 'borrowed' }]);
  });

  it('names banned Hand-marked characters, whose Light Cones are unknown', () => {
    const marks = { '1004': { owned: true, at: 1 }, '1005': { owned: true, at: 1 } };
    expect(found(null, team(), marks)).toEqual({ groups: [], unknown: ['Welt'] });
    expect(found([character(1004, cone(20004))], team(), marks).unknown).toEqual([]);
  });
});

describe('the Unused Light Cones section', () => {
  const UID = '600000001';
  let state: EndgameState;
  let period: ShownPeriod;

  function mount(): void {
    document.body.replaceChildren(renderEndgameView(period, 'America', state, mount));
  }
  const section = () => document.querySelector<HTMLDetailsElement>('.endgame-team .endgame-cones')!;
  const lines = () => [...section().querySelectorAll('p, h3, li')].map((n) => n.textContent);

  beforeEach(() => {
    localStorage.clear();
    state = createEndgameState();
    period = { number: 1, record: RECORD, status: 'running' };
    ensureAccount('hsr', UID);
  });

  it('asks for an import, and still names banned Hand-marked characters', () => {
    setMark(UID, '1004', true);
    mount();
    expect(lines()).toEqual([
      'Import your Roster to see which Light Cones are on banned characters.',
      'Light Cones unknown for: Welt',
    ]);
  });

  it('says when nothing is stuck, and when bans are not checked', () => {
    saveRoster(UID, [character(1005, cone(23004))]);
    mount();
    expect(lines()).toEqual(['No Light Cones in your import are on banned characters.']);
    period = { number: 2, record: null, status: 'running' };
    mount();
    expect(lines()).toEqual(["Bans aren't being checked for this period, so no Light Cones can be listed."]);
  });

  it('lists each Path with its Light Cones and takers', () => {
    saveRoster(UID, [character(1206, cone(20000, 5, 60)), character(1002, cone(99999, 1, 1, 'Mystery', 4))]);
    mount();
    expect(lines()).toEqual([
      'The Hunt',
      'Arrows · 3★ · S5 · Lv. 60 · on Sushang',
      'No usable character in the Challenge team is The Hunt.',
      'Path unknown',
      'Mystery · 4★ · S1 · Lv. 1 · on Dan Heng',
    ]);
  });

  it('shows what each taker holds', () => {
    saveRoster(UID, [character(1206, cone(20002)), character(1008)]);
    mount();
    document.querySelector<HTMLElement>('.endgame-roster [aria-label^="Arlan,"]')!.click();
    expect(lines()).toContain('Arlan: nothing equipped');
  });

  it('stays open across redraws', () => {
    mount();
    section().open = true;
    section().dispatchEvent(new Event('toggle'));
    mount();
    expect(section().open).toBe(true);
  });
});
