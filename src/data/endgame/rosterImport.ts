/**
 * Reads a pasted HoYoLAB `avatar/info` response into the trimmed characters
 * the planner stores; everything else in it is discarded. Errors are plain
 * strings shown verbatim in the import dialog, and never quote the paste, which
 * may hold login data.
 */
import type { Element, Path } from './periods.ts';

export interface RosterLightCone {
  id: number;
  level: number;
  superimposition: number;
  /** In the imported page's language; used only if the site's list lacks the id. */
  name: string;
  rarity: number;
}

export interface RosterCharacter {
  id: number;
  level: number;
  eidolon: number;
  name: string;
  /** Null when the response names a Path or element this build doesn't know. */
  path: Path | null;
  element: Element | null;
  rarity: number;
  lightCone: RosterLightCone | null;
  /** Hand-marked in a Shared roster: owned, but the level, Eidolon and Light
   * Cone are unknown (stored as 0, 0 and null). */
  buildUnknown?: true;
}

export type RosterParseResult =
  | { ok: true; characters: RosterCharacter[] }
  | { ok: false; error: string };

/** HoYoLAB's `base_type` numbers, from 1. */
const BASE_TYPES: Path[] = [
  'Destruction', 'The Hunt', 'Erudition', 'Harmony', 'Nihility',
  'Preservation', 'Abundance', 'Remembrance', 'Elation',
];
const ELEMENTS: Element[] = ['Physical', 'Fire', 'Ice', 'Lightning', 'Wind', 'Quantum', 'Imaginary'];

const HOW_TO_COPY = 'On the request, open the Response tab and copy all of it.';
const ERRORS = {
  empty: 'Paste the response into the box first.',
  login:
    `That is a copy of the request (cURL, fetch or HAR), not of the response. It can contain your login data, so don't share it with anyone. ${HOW_TO_COPY}`,
  incomplete: `That JSON is incomplete: the end is missing. ${HOW_TO_COPY}`,
  notJson: `That isn't JSON. ${HOW_TO_COPY}`,
  notList: `That is not a character list. Copy the response of the "avatar/info" request.`,
  overview:
    'That is the Battle Records home page data, which has no Light Cones. Open your all-characters page (or one character) and copy the "avatar/info" response.',
  otherGame: 'That is data for another game. Copy your Honkai: Star Rail characters.',
};

export const UID_HINT = 'Enter your Star Rail UID: the 9 or 10 digit number shown in-game.';

export function isUid(value: string): boolean {
  return /^\d{9,10}$/.test(value);
}

/** The start of "Copy as cURL", "Copy as fetch" and "Copy as PowerShell". */
const REQUEST_COPY = /^(curl\b|fetch\(|\$session\b|Invoke-WebRequest\b)/i;

type Fields = Record<string, unknown>;

const isObject = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const fail = (error: string): RosterParseResult => ({ ok: false, error });

function isOtherGame(root: Fields, data: Fields, list: unknown): boolean {
  // Our own pull-history payload, or a Genshin record.
  if (typeof root.game === 'string' && root.game !== 'hsr') return true;
  if (Array.isArray(data.avatars)) return true;
  if (Array.isArray(data.list) && data.list.some((c) => isObject(c) && 'weapon' in c)) return true;
  // A Zenless Zone Zero agent list.
  return Array.isArray(list) && list.some((c) => isObject(c) && 'avatar_profession' in c);
}

function lightCone(equip: unknown): RosterLightCone | null | undefined {
  if (equip === null) return null;
  if (!isObject(equip)) return undefined;
  const { id, level, rank, name, rarity } = equip;
  if (!isNumber(id) || !isNumber(level) || !isNumber(rank) || !isNumber(rarity)) return undefined;
  return { id, name: typeof name === 'string' ? name : '', level, superimposition: rank, rarity };
}

function character(raw: unknown): RosterCharacter | null {
  if (!isObject(raw)) return null;
  const { id, name, level, rank, rarity, element, base_type } = raw;
  const cone = lightCone(raw.equip);
  if (!isNumber(id) || !isNumber(level) || !isNumber(rank) || !isNumber(rarity)) return null;
  if (typeof name !== 'string' || cone === undefined) return null;
  return {
    id,
    name,
    level,
    eidolon: rank,
    path: (isNumber(base_type) && BASE_TYPES[base_type - 1]) || null,
    element: ELEMENTS.find((e) => e.toLowerCase() === String(element).toLowerCase()) ?? null,
    rarity,
    lightCone: cone,
  };
}

export function parseRosterPaste(text: string): RosterParseResult {
  const trimmed = text.trim();
  if (!trimmed) return fail(ERRORS.empty);
  if (REQUEST_COPY.test(trimmed)) return fail(ERRORS.login);

  let root: unknown;
  try {
    root = JSON.parse(trimmed);
  } catch {
    if (!trimmed.startsWith('{')) return fail(ERRORS.notJson);
    return fail(trimmed.endsWith('}') ? ERRORS.notJson : ERRORS.incomplete);
  }
  if (!isObject(root)) return fail(ERRORS.notList);
  if (isObject(root.log) && Array.isArray(root.log.entries)) return fail(ERRORS.login);
  if (isNumber(root.retcode) && root.retcode !== 0) {
    return fail(`HoYoLAB returned an error instead of your characters: ${String(root.message)} (code ${root.retcode}).`);
  }

  const data = isObject(root.data) ? root.data : {};
  const list = data.avatar_list;
  if (isOtherGame(root, data, list)) return fail(ERRORS.otherGame);
  if (!Array.isArray(list) || !list.length) return fail(ERRORS.notList);
  if (list.every((c) => isObject(c) && !('equip' in c))) return fail(ERRORS.overview);

  const characters = new Map<number, RosterCharacter>();
  for (const raw of list) {
    const parsed = character(raw);
    if (!parsed) return fail(ERRORS.notList);
    characters.set(parsed.id, parsed);
  }
  return { ok: true, characters: [...characters.values()] };
}
