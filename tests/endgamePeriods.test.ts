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
    const shown = selectPeriod(dated, 'Asia', utc('2027-04-10T00:00'));
    expect(shown).toEqual({ number: 3, record: null, status: 'running' });
  });

  it('keeps counting six-week periods from the last end date, on each server', () => {
    // Period 2 is counted from 2027-02-21 04:00, so 3 starts 04-04 and 4 starts 05-16.
    expect(selectPeriod(dated, 'Asia', utc('2027-04-03T19:59'))).toMatchObject({ number: 2, status: 'running' });
    expect(selectPeriod(dated, 'Asia', utc('2027-04-03T20:00'))).toMatchObject({ number: 3, status: 'running' });
    expect(selectPeriod(dated, 'America', utc('2027-04-03T20:00'))).toMatchObject({ number: 2, status: 'running' });
    // A year of six-week periods after the last record.
    expect(selectPeriod(dated, 'Asia', utc('2028-02-20T00:00')).number).toBe(10);
  });

  it('counts from the end date of the latest record with one', () => {
    const one: PeriodRecord[] = [{ number: 1, start: '2027-01-01 04:00', end: '2027-01-08 04:00' }];
    expect(selectPeriod(one, 'Asia', utc('2027-01-08T00:00'))).toMatchObject({ number: 2, status: 'running' });
    expect(selectPeriod(one, 'Asia', utc('2027-02-19T00:00')).number).toBe(3);
  });

  it('classes a record with no dates by the counted ones', () => {
    const records: PeriodRecord[] = [{ number: 1, start: '2027-01-01 04:00' }, { number: 3 }];
    // Period 2 has no record; it is counted to 2027-03-25, and 3 from then to 05-06.
    expect(selectPeriod(records, 'Asia', utc('2027-03-01T00:00'))).toMatchObject({ number: 2, record: null });
    expect(selectPeriod(records, 'Asia', utc('2027-04-01T00:00'))).toEqual(
      { number: 3, record: { number: 3 }, status: 'running' },
    );
    expect(selectPeriod(records, 'Asia', utc('2027-05-10T00:00'))).toMatchObject({ number: 4, record: null });
  });

  it('is upcoming again when a late record says the period has not started', () => {
    const now = utc('2027-02-25T00:00');
    const before: PeriodRecord[] = [{ number: 1, start: '2027-01-01 04:00' }];
    expect(selectPeriod(before, 'Asia', now)).toMatchObject({ number: 2, status: 'running' });
    const after: PeriodRecord[] = [...before, { number: 2, start: '2027-03-01 04:00' }];
    expect(selectPeriod(after, 'Asia', now)).toMatchObject({ number: 2, status: 'upcoming' });
  });
});
