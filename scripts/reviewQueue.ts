/**
 * The weekly review queue for the generated lists: what is new, changed or
 * gone, and what the maintainer is told about it.
 *
 * New and changed entries go into one pull request. A removal in any list holds
 * the whole run back and opens an issue instead, because nothing distinguishes
 * a real delisting from a wiki API call having a bad day except a human reading
 * the names.
 */

export const BLOCKLIST_PATH = 'scripts/queue-blocklist.json';

export interface ListPlan<T> {
  /** Keys, sorted. */
  added: string[];
  changed: string[];
  removed: string[];
  refused: boolean;
  /** What the list should now hold. */
  entries: Map<string, T>;
}

/**
 * Compares a committed list with a freshly swept one. A blocked key is frozen
 * at whatever is committed: it is never added, changed or counted as removed.
 */
export function planList<T>(
  committed: ReadonlyMap<string, T> | null,
  fresh: ReadonlyMap<string, T>,
  blocked: ReadonlySet<string>,
  force: boolean,
): ListPlan<T> {
  const before = committed ?? new Map<string, T>();
  const entries = new Map(fresh);
  for (const key of blocked) {
    if (before.has(key)) entries.set(key, before.get(key)!);
    else entries.delete(key);
  }

  const added = [...entries.keys()].filter((k) => !before.has(k)).sort();
  const changed = [...entries.keys()]
    .filter((k) => before.has(k) && JSON.stringify(before.get(k)) !== JSON.stringify(entries.get(k)))
    .sort();
  const removed = [...before.keys()].filter((k) => !entries.has(k)).sort();
  return { added, changed, removed, refused: removed.length > 0 && !force, entries };
}

/** One list's outcome, with each entry already worded for a person. */
export interface ListSummary {
  label: string;
  added: string[];
  changed: string[];
  removed: string[];
  refused: boolean;
}

export interface QueueSummary {
  lists: ListSummary[];
}

export function summarise<T>(
  label: string,
  committed: ReadonlyMap<string, T> | null,
  plan: ListPlan<T>,
  describe: (entry: T) => string,
): ListSummary {
  // A name-only list is keyed by the name itself, so it isn't printed twice.
  const line = (key: string, entry: T) => {
    const text = describe(entry);
    return text === key ? key : `${text} (\`${key}\`)`;
  };
  return {
    label,
    added: plan.added.map((k) => line(k, plan.entries.get(k)!)),
    changed: plan.changed.map((k) => {
      const was = describe(committed!.get(k)!);
      return `${was} → ${line(k, plan.entries.get(k)!)}`;
    }),
    removed: plan.removed.map((k) => line(k, committed!.get(k)!)),
    refused: plan.refused,
  };
}

/** Whether any list would lose an entry, which holds the whole run back. */
export function hasRemovals(summary: QueueSummary): boolean {
  return summary.lists.some((l) => l.refused);
}

function sections(summary: QueueSummary, heading: string, pick: (l: ListSummary) => string[]): string[] {
  const lines: string[] = [];
  for (const list of summary.lists) {
    const entries = pick(list);
    if (entries.length) lines.push(`### ${heading}: ${list.label}`, '', ...entries.map((e) => `- ${e}`), '');
  }
  return lines;
}

const HOW_TO_BLOCK =
  `To refuse an entry, add its key to \`${BLOCKLIST_PATH}\` on main (characters and Light Cones ` +
  'by id, portraits by name). The job runs again on that push.';

export function renderPrBody(summary: QueueSummary): string {
  return [
    'Weekly list sweep. Merging this publishes the entries below.',
    '',
    ...sections(summary, 'New', (l) => l.added),
    ...sections(summary, 'Changed', (l) => l.changed),
    HOW_TO_BLOCK,
  ].join('\n');
}

export function renderIssueBody(summary: QueueSummary): string {
  return [
    'The weekly list sweep found entries that have disappeared from the wiki.',
    '',
    'No pull request was opened or updated for this run.',
    '',
    ...sections(summary, 'Gone', (l) => l.removed),
    'If the removal is real, run `npm run gen:lists -- --force` locally and open a pull request. ' +
      'To keep an entry instead, block it.',
    '',
    HOW_TO_BLOCK,
  ].join('\n');
}

const DISCORD_LIMIT = 2000;

export interface Notice {
  userId: string;
  /** The open queue pull request and removal issue; empty when there is none. */
  prUrl: string;
  issueUrl: string;
  /** Null when the sweep itself failed. */
  summary: QueueSummary | null;
}

/** The Discord webhook payload, or null when nothing is waiting. */
export function discordMessage({ userId, prUrl, issueUrl, summary }: Notice) {
  if (!prUrl && !issueUrl) return null;

  const mention = userId ? `<@${userId}> ` : '';
  const head = [
    `${mention}The GachaGremlin list queue is waiting on you.`,
    ...(prUrl ? [`Review and merge: <${prUrl}>`] : []),
    ...(issueUrl ? [`Entries disappeared: <${issueUrl}>`] : []),
  ].join('\n');
  const foot = `To refuse an entry, add it to \`${BLOCKLIST_PATH}\` on main.`;

  // A run with a removal queues nothing, so it names what is gone instead.
  const gone = summary !== null && hasRemovals(summary);
  const names = (summary?.lists ?? []).flatMap((l) =>
    (gone ? l.removed : l.added).map((e) => `• ${e} (${l.label})`),
  );
  // Room left for names once the fixed parts and an "and N more" line are in.
  let room = DISCORD_LIMIT - head.length - foot.length - 40;
  const shown: string[] = [];
  for (const name of names) {
    room -= name.length + 1;
    if (room < 0) break;
    shown.push(name);
  }
  if (shown.length < names.length) shown.push(`…and ${names.length - shown.length} more`);

  return {
    content: [head, ...(shown.length ? [gone ? 'Gone:' : 'New:', ...shown] : []), foot].join('\n'),
    allowed_mentions: { users: userId ? [userId] : [] },
  };
}
