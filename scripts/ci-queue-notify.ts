/**
 * Posts the Discord notice for whatever is waiting in the queue. Reads
 * DISCORD_WEBHOOK_URL, DISCORD_USER_ID, PR_URL and ISSUE_URL from the
 * environment; says nothing when neither URL is set.
 *
 * Run: `npx tsx scripts/ci-queue-notify.ts <summary-file>`
 */
import { existsSync, readFileSync } from 'node:fs';
import { discordMessage } from './reviewQueue.ts';

async function main(): Promise<void> {
  const [summaryPath] = process.argv.slice(2);
  const { DISCORD_WEBHOOK_URL, DISCORD_USER_ID = '', PR_URL = '', ISSUE_URL = '' } = process.env;

  const summary = summaryPath && existsSync(summaryPath) ? JSON.parse(readFileSync(summaryPath, 'utf8')) : null;
  const message = discordMessage({ userId: DISCORD_USER_ID, prUrl: PR_URL, issueUrl: ISSUE_URL, summary });
  if (!message) return console.log('Nothing is waiting; no message sent.');
  if (!DISCORD_WEBHOOK_URL) return console.log('::warning::DISCORD_WEBHOOK_URL is not set; no message sent.');

  const res = await fetch(DISCORD_WEBHOOK_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(message),
  });
  // The URL is a secret, so only the status is reported.
  if (!res.ok) throw new Error(`Discord webhook answered HTTP ${res.status}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : 'Discord notice failed');
  process.exitCode = 1;
});
