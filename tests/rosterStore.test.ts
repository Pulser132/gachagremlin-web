// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { clearRoster, loadRoster, saveRoster } from '../src/data/endgame/rosterStore.ts';
import { parseRosterPaste } from '../src/data/endgame/rosterImport.ts';
import { deleteAccount, ensureAccount, getActiveUid, importPayload, listAccounts, setNickname } from '../src/data/wishes/store.ts';
import { rawCharacter, rawResponse } from './rosterFixtures.ts';

const UID = '600000001';

function characters(...ids: number[]) {
  const result = parseRosterPaste(rawResponse(ids.map((id) => rawCharacter({ id }))));
  if (!result.ok) throw new Error(result.error);
  return result.characters;
}

beforeEach(() => localStorage.clear());

describe('Roster storage', () => {
  it('keeps one Roster per UID and replaces it on the next import', () => {
    saveRoster(UID, characters(1005, 1006), () => 1);
    saveRoster('600000002', characters(1001), () => 2);
    saveRoster(UID, characters(1102), () => 3);
    expect(loadRoster(UID)).toEqual({ importedAt: 3, characters: characters(1102) });
    expect(loadRoster('600000002')?.characters).toHaveLength(1);
  });

  it('gives a roster-only UID an account in the shared switcher', () => {
    saveRoster(UID, characters(1005));
    expect(listAccounts('hsr')).toEqual([{ uid: UID, nickname: undefined }]);
    expect(getActiveUid('hsr')).toBe(UID);
  });

  it('leaves an account with pull history as it was', () => {
    const pull = { id: '1', bannerType: '11', name: 'Kafka', itemType: 'Character', rank: '5', time: '2026-01-01 00:00:00' };
    importPayload({ game: 'hsr', uid: UID, region: 'prod_official_usa', items: [pull] });
    setNickname('hsr', UID, 'Main');
    const account = ensureAccount('hsr', UID);
    expect(account.items).toEqual([pull]);
    expect(account.nickname).toBe('Main');
  });

  it('clears the Roster and keeps the account', () => {
    saveRoster(UID, characters(1005));
    clearRoster(UID);
    expect(loadRoster(UID)).toBeNull();
    expect(listAccounts('hsr')).toHaveLength(1);
  });

  it('removes the Roster when the account is deleted', () => {
    saveRoster(UID, characters(1005));
    deleteAccount('hsr', UID);
    expect(loadRoster(UID)).toBeNull();
    expect(listAccounts('hsr')).toEqual([]);
  });

  it('keeps the Star Rail Roster when another game drops the same UID', () => {
    saveRoster(UID, characters(1005));
    ensureAccount('genshin', UID);
    deleteAccount('genshin', UID);
    expect(loadRoster(UID)).not.toBeNull();
  });

  it('treats a corrupt entry as no Roster', () => {
    localStorage.setItem(`gachagremlin:roster:hsr:${UID}`, '{"importedAt":1}');
    expect(loadRoster(UID)).toBeNull();
  });
});
