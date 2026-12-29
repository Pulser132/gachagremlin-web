import { describe, expect, it } from 'vitest';
import {
  discordMessage,
  hasRemovals,
  planList,
  renderIssueBody,
  renderPrBody,
  summarise,
  type QueueSummary,
} from '../scripts/reviewQueue.ts';

const map = (entries: Record<string, string>) => new Map(Object.entries(entries));
const none = new Set<string>();

describe('planList', () => {
  it('lists new and changed entries separately', () => {
    const plan = planList(map({ '1': 'a' }), map({ '1': 'b', '2': 'c' }), none, false);
    expect(plan).toMatchObject({ added: ['2'], changed: ['1'], removed: [], refused: false });
  });

  it('refuses a removal unless forced', () => {
    expect(planList(map({ '1': 'a' }), map({}), none, false)).toMatchObject({ removed: ['1'], refused: true });
    expect(planList(map({ '1': 'a' }), map({}), none, true)).toMatchObject({ removed: ['1'], refused: false });
  });

  it('treats a first run as all new', () => {
    expect(planList(null, map({ '1': 'a' }), none, false)).toMatchObject({ added: ['1'], refused: false });
  });

  describe('block list', () => {
    it('drops a blocked new entry', () => {
      const plan = planList(map({}), map({ '2': 'c' }), new Set(['2']), false);
      expect(plan.added).toEqual([]);
      expect(plan.entries.has('2')).toBe(false);
    });

    it('keeps the committed entry when a change to it is blocked', () => {
      const plan = planList(map({ '1': 'a' }), map({ '1': 'b' }), new Set(['1']), false);
      expect(plan.changed).toEqual([]);
      expect(plan.entries.get('1')).toBe('a');
    });

    it('does not count a blocked entry as a removal', () => {
      const plan = planList(map({ '1': 'a' }), map({}), new Set(['1']), false);
      expect(plan).toMatchObject({ removed: [], refused: false });
      expect(plan.entries.get('1')).toBe('a');
    });
  });
});

const list = (label: string, committed: Record<string, string>, fresh: Record<string, string>) =>
  summarise(label, map(committed), planList(map(committed), map(fresh), none, false), (v) => v);

describe('the weekly run', () => {
  const additions: QueueSummary = {
    lists: [list('characters', { '1': 'Acheron' }, { '1': 'Acheron II', '2': 'Kafka' })],
  };
  const removal: QueueSummary = {
    lists: [...additions.lists, list('lightcones', { '9': 'Arrows' }, {})],
  };

  it('queues a pull request for new and changed entries', () => {
    expect(hasRemovals(additions)).toBe(false);
    const body = renderPrBody(additions);
    expect(body).toMatch(/New[\s\S]*Kafka \(`2`\)[\s\S]*Changed[\s\S]*Acheron → Acheron II \(`1`\)/);
    expect(body).toContain('scripts/queue-blocklist.json');
  });

  it('holds the pull request back when any list has a removal', () => {
    expect(hasRemovals(removal)).toBe(true);
    expect(renderIssueBody(removal)).toContain('Arrows (`9`)');
  });
});

describe('discordMessage', () => {
  const summary: QueueSummary = { lists: [list('characters', {}, { '2': 'Kafka' })] };

  it('mentions the maintainer with the new names, the link and how to block', () => {
    const msg = discordMessage({ userId: '42', prUrl: 'https://x/pull/1', issueUrl: '', summary })!;
    expect(msg.content).toContain('<@42>');
    expect(msg.content).toContain('Kafka');
    expect(msg.content).toContain('https://x/pull/1');
    expect(msg.content).toContain('queue-blocklist.json');
    expect(msg.allowed_mentions).toEqual({ users: ['42'] });
  });

  it('still reminds about a waiting issue when the run produced no summary', () => {
    const msg = discordMessage({ userId: '42', prUrl: '', issueUrl: 'https://x/issues/2', summary: null })!;
    expect(msg.content).toContain('https://x/issues/2');
  });

  it('names what is gone, not what is new, when a removal holds the run', () => {
    const held: QueueSummary = { lists: [...summary.lists, list('lightcones', { '9': 'Arrows' }, {})] };
    const msg = discordMessage({ userId: '42', prUrl: '', issueUrl: 'https://x/issues/2', summary: held })!;
    expect(msg.content).toContain('Arrows');
    expect(msg.content).not.toContain('Kafka');
  });

  it('says nothing when the queue is empty', () => {
    expect(discordMessage({ userId: '42', prUrl: '', issueUrl: '', summary })).toBeNull();
  });

  it('stays within Discord’s 2000 characters', () => {
    const many = Object.fromEntries(Array.from({ length: 500 }, (_, i) => [String(i), `Name number ${i}`]));
    const msg = discordMessage({
      userId: '42', prUrl: 'https://x/pull/1', issueUrl: '',
      summary: { lists: [list('characters', {}, many)] },
    })!;
    expect(msg.content.length).toBeLessThanOrEqual(2000);
    expect(msg.content).toContain('https://x/pull/1');
    expect(msg.content).toContain('queue-blocklist.json');
  });
});
