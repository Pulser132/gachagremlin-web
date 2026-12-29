import { describe, expect, it } from 'vitest';
import { parseRosterPaste } from '../src/data/endgame/rosterImport.ts';
import { rawCharacter, rawResponse } from './rosterFixtures.ts';

function characters(text: string) {
  const result = parseRosterPaste(text);
  if (!result.ok) throw new Error(result.error);
  return result.characters;
}

function error(text: string): string {
  const result = parseRosterPaste(text);
  if (result.ok) throw new Error('expected the paste to be refused');
  return result.error;
}

describe('parseRosterPaste', () => {
  it('keeps only the fields the planner stores', () => {
    expect(characters(rawResponse())).toEqual([
      {
        id: 1005,
        name: 'Kafka',
        level: 80,
        eidolon: 2,
        path: 'Nihility',
        element: 'Lightning',
        rarity: 5,
        lightCone: { id: 21001, name: 'Good Night and Sleep Well', level: 70, superimposition: 3, rarity: 4 },
      },
    ]);
  });

  it('accepts a character with no Light Cone', () => {
    expect(characters(rawResponse([rawCharacter({ equip: null })]))[0].lightCone).toBeNull();
  });

  it('accepts a character and a Light Cone the site does not know', () => {
    const [stranger] = characters(
      rawResponse([
        rawCharacter({
          id: 1999,
          name: 'Nouveau',
          base_type: 12,
          element: 'void',
          equip: { id: 29999, level: 1, rank: 1, name: 'Unheard', rarity: 5 },
        }),
      ]),
    );
    expect(stranger).toMatchObject({ id: 1999, name: 'Nouveau', path: null, element: null });
    expect(stranger.lightCone).toMatchObject({ id: 29999, name: 'Unheard', rarity: 5 });
  });

  it('lists a repeated character once', () => {
    expect(characters(rawResponse([rawCharacter(), rawCharacter()]))).toHaveLength(1);
  });

  it('accepts a paste well over 2.5 MB', () => {
    const list = Array.from({ length: 90 }, (_, i) => rawCharacter({ id: 1001 + i, skills: 'x'.repeat(40_000) }));
    const text = rawResponse(list);
    expect(text.length).toBeGreaterThan(3_000_000);
    expect(characters(text)).toHaveLength(90);
  });

  it('asks for something to be pasted', () => {
    expect(error('   ')).toMatch(/paste/i);
  });

  it('says when the JSON is incomplete', () => {
    expect(error(rawResponse().slice(0, 200))).toMatch(/incomplete/i);
  });

  it('says when the text is not the response at all', () => {
    expect(error('hello')).toMatch(/JSON/);
    expect(error('[1,2]')).toMatch(/not a character list/i);
    expect(error('{"retcode":0,"data":{"avatar_list":[]}}')).toMatch(/not a character list/i);
  });

  it('refuses the records home (index) data', () => {
    const { equip: _equip, ...overview } = rawCharacter();
    const text = JSON.stringify({ retcode: 0, data: { stats: {}, avatar_list: [overview] } });
    expect(error(text)).toMatch(/home page/i);
  });

  it('refuses another game', () => {
    const genshin = { retcode: 0, data: { avatars: [{ id: 10000002, element: 'Cryo', weapon: {} }] } };
    expect(error(JSON.stringify(genshin))).toMatch(/another game/i);
    const genshinList = { retcode: 0, data: { list: [{ id: 10000002, element: 'Cryo', weapon: {} }] } };
    expect(error(JSON.stringify(genshinList))).toMatch(/another game/i);
    const zzz = { retcode: 0, data: { avatar_list: [{ id: 1011, avatar_profession: 1, rarity: 'A' }] } };
    expect(error(JSON.stringify(zzz))).toMatch(/another game/i);
    expect(error(JSON.stringify({ game: 'genshin', uid: '1', items: [] }))).toMatch(/another game/i);
  });

  it('shows a HoYoLAB error', () => {
    expect(error('{"retcode":10001,"message":"Please log in","data":null}')).toBe(
      'HoYoLAB returned an error instead of your characters: Please log in (code 10001).',
    );
  });

  it.each([
    ["curl 'https://example.invalid/hkrpg/api/avatar/info' -H 'cookie: ltoken=secret'"],
    ['curl ^"https://example.invalid/avatar/info^" -b ^"ltoken=secret^"'],
    ['fetch("https://example.invalid/avatar/info", {"headers": {"cookie": "ltoken=secret"}});'],
    ['$session = New-Object Microsoft.PowerShell.Commands.WebRequestSession\nInvoke-WebRequest -Uri "x"'],
    [JSON.stringify({ log: { entries: [{ request: { cookies: [{ value: 'secret' }] } }] } })],
  ])('warns that a cURL or HAR copy can contain login data: %s', (text) => {
    const message = error(text);
    expect(message).toMatch(/login/i);
    expect(message).not.toContain('secret');
  });
});
