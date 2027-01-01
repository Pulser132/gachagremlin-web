/**
 * Isee's Odyssey Challenge periods: the hand-added records, and which period
 * to show. Terms are as in CONTEXT.md.
 */
import type { Region } from '../../types.ts';
import { GAME_CONFIGS } from '../wiki/games.ts';
import { toUnix } from '../wiki/times.ts';

export const PATHS = [
  'Destruction', 'The Hunt', 'Erudition', 'Harmony', 'Nihility',
  'Preservation', 'Abundance', 'Remembrance', 'Elation', 'Finality',
] as const;

export type Path = (typeof PATHS)[number];

export type Element = 'Physical' | 'Fire' | 'Ice' | 'Lightning' | 'Wind' | 'Quantum' | 'Imaginary';

export interface Stage {
  /** "1" to "12"; a choice stage has one entry per side ("7A", "7B"). */
  id: string;
  kind: 'normal' | 'elite';
  boss?: string;
  weaknesses?: Element[];
}

/** One hand-added record. A field left out has not been announced. */
export interface PeriodRecord {
  number: number;
  /** "YYYY-MM-DD HH:MM" server-local wall-clock. */
  start?: string;
  end?: string;
  bannedPaths?: Path[];
  bannedElements?: Element[];
  /** Character ids, as the wiki's character module numbers them. */
  trial?: number[];
  fortune?: number[];
  fairwind?: number[];
  /** Left out: the period uses period one's layout. */
  stages?: Stage[];
  /** Sections the maintainer has confirmed; the rest are a Preview. */
  confirmed?: Partial<Record<'dates' | 'bans' | 'characters' | 'stages', boolean>>;
}

const NORMAL_STAGES = new Set(['1', '2', '4', '6']);

export const DEFAULT_STAGES: Stage[] = ['1', '2', '3', '4', '5', '6', '7A', '7B', '8', '9', '10', '11', '12'].map(
  (id) => ({ id, kind: NORMAL_STAGES.has(id) ? 'normal' : 'elite' }),
);

/** Period one, from the official Developer Radio post; names matched to its
 * portraits by a third-party guide. */
export const PERIOD_RECORDS: PeriodRecord[] = [
  {
    number: 1,
    bannedPaths: ['The Hunt'],
    bannedElements: ['Imaginary'],
    // Phainon, Saber, Lingsha, Robin
    trial: [1408, 1014, 1222, 1309],
    // Himeko • Nova, Castorice, The Herta, Lingsha, Yunli, Jingliu, Jing Yuan, Bronya, Bailu, Hanya
    fortune: [1510, 1407, 1401, 1222, 1221, 1212, 1204, 1101, 1211, 1215],
    // Silver Wolf LV.999, Ashveil, Boothill, Rappa
    fairwind: [1506, 1504, 1315, 1317],
  },
];

/** Rules the official post doesn't settle. The maintainer removes each one by
 * hand once it is confirmed. */
export const ASSUMED_RULES: string[] = [
  'Trial and borrowed characters take places in the 24 and have two uses each. Both are optional.',
  'Trailblazer and March 7th are each one character (one place, two uses) with one Path for the whole Plan. Bans apply to the chosen Path.',
  'A trial character you own appears once, as your copy or the trial copy, never both.',
  "Any one character can be marked borrowed, owned or not. It can't sit beside an owned or trial copy of itself, and bans still apply.",
];

const SIX_WEEKS_SECONDS = 6 * 7 * 24 * 60 * 60;

/** The record's wall-clock time as a Unix instant on that region's server. */
export function serverUnix(walltime: string, region: Region): number {
  const servers = GAME_CONFIGS.hsr.servers;
  const [y, mo, d, h, mi] = walltime.split(/[- :]/).map(Number);
  return toUnix(y, mo, d, h, mi, servers[region] ?? servers.Asia!);
}

export interface ShownPeriod {
  number: number;
  record: PeriodRecord | null;
  status: 'upcoming' | 'running' | 'ended';
}

/** The first period that hasn't ended on the region's server. Periods with no
 * record, and records with no dates, are placed by counting six weeks at a time
 * from the dated ones before them, however far that goes; the counted dates are
 * for this only and are never shown. */
export function selectPeriod(records: PeriodRecord[], region: Region, nowMs: number): ShownPeriod {
  const now = nowMs / 1000;
  const byNumber = new Map(records.map((r) => [r.number, r]));
  // A later period having started ends those before it, whatever their dates.
  const started = Math.max(
    0,
    ...records.filter((r) => r.start && now >= serverUnix(r.start, region)).map((r) => r.number),
  );
  let previousEnd: number | null = null;
  // Ends: past the records, counted periods either move past now or have no dates.
  for (let number = 1; ; number++) {
    const record = byNumber.get(number) ?? null;
    const start: number | null = record?.start ? serverUnix(record.start, region) : previousEnd;
    const end: number | null = record?.end
      ? serverUnix(record.end, region)
      : start === null ? null : start + SIX_WEEKS_SECONDS;
    previousEnd = end;
    if (number < started || (end !== null && now >= end)) continue;
    return { number, record, status: start !== null && now >= start ? 'running' : 'upcoming' };
  }
}
