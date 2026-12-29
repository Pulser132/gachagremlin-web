/**
 * Synthetic HoYoLAB `avatar/info` responses. Written by hand from the field
 * list in the research notes; never put a real response here.
 */
export interface RawCharacter {
  [key: string]: unknown;
}

export function rawCharacter(over: RawCharacter = {}): RawCharacter {
  return {
    id: 1005,
    name: 'Kafka',
    level: 80,
    rank: 2,
    rarity: 5,
    element: 'lightning',
    base_type: 5,
    icon: 'https://example.invalid/kafka.png',
    relics: [{ id: 1, name: 'Synthetic relic' }],
    equip: {
      id: 21001,
      level: 70,
      rank: 3,
      name: 'Good Night and Sleep Well',
      rarity: 4,
      icon: 'https://example.invalid/cone.png',
      desc: 'Synthetic text',
    },
    ...over,
  };
}

export function rawResponse(avatar_list: RawCharacter[] = [rawCharacter()], over: object = {}): string {
  return JSON.stringify({ retcode: 0, message: 'OK', data: { avatar_list, equip_wiki: {} }, ...over });
}
