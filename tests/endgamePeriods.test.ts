import { describe, expect, it } from 'vitest';
import { PERIOD_RECORDS, selectPeriod, type PeriodRecord } from '../src/data/endgame/periods.ts';

const utc = (iso: string): number => Date.parse(`${iso}Z`);
const dated: PeriodRecord[] = [
  { number: 1, start: '2027-01-10 04:00', end: '2027-02-20 04:00' },
  { number: 2, start: '2027-02-21 04:00' },
];

describe('selectPeriod', () => {
  it('shows period one as upcoming while no record has a start date', () => {
    const shown = selectPeriod(PERIOD_RECORDS, 'America', utc('2030-01-01T00:00'));
    expect(shown.number).toBe(1);
    expect(shown.status).toBe('upcoming');
    expect(shown.record?.start).toBeUndefined();
  });

  it('turns running at the start time of each server region', () => {
    // 04:00 on the 10th is 2027-01-09 20:00 UTC in Asia and 2027-01-10 09:00 UTC in America.
    const now = utc('2027-01-09T21:00');
    expect(selectPeriod(dated, 'Asia', now).status).toBe('running');
    expect(selectPeriod(dated, 'America', now).status).toBe('upcoming');
  });

  it('moves to the next record once the current one ends in that region', () => {
    const now = utc('2027-02-20T00:00'); // Asia ended 4h ago; America ends in 9h
    expect(selectPeriod(dated, 'America', now)).toMatchObject({ number: 1, status: 'running' });
    expect(selectPeriod(dated, 'Asia', now)).toMatchObject({ number: 2, status: 'upcoming' });
  });

  it('ends a record with no end date six weeks after its start', () => {
    const one: PeriodRecord[] = [{ number: 1, start: '2027-01-01 04:00' }, { number: 2 }];
    expect(selectPeriod(one, 'Asia', utc('2027-02-11T19:59')).number).toBe(1);
    expect(selectPeriod(one, 'Asia', utc('2027-02-11T20:00'))).toMatchObject({ number: 2, status: 'running' });
  });

  it('ends an undated record once a later one has started', () => {
    const later: PeriodRecord[] = [{ number: 1 }, { number: 2, start: '2027-01-01 04:00' }];
    expect(selectPeriod(later, 'Asia', utc('2027-01-02T00:00'))).toMatchObject({ number: 2, status: 'running' });
    expect(selectPeriod(later, 'Asia', utc('2026-12-01T00:00'))).toMatchObject({ number: 1, status: 'upcoming' });
  });

  it('has no record once every record has ended', () => {
    const shown = selectPeriod(dated, 'Asia', utc('2028-01-01T00:00'));
    expect(shown).toEqual({ number: 3, record: null, status: 'running' });
  });
});
