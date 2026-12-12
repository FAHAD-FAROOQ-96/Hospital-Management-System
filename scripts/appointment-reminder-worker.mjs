import { setTimeout as delay } from 'node:timers/promises';

const token = process.env.HMS_REMINDER_WORKER_TOKEN;
if (!token || token.length < 32) throw new Error('Set a reminder worker token with at least 32 characters.');
const base = new URL(process.env.HMS_REMINDER_APP_URL || process.env.BETTER_AUTH_URL || 'http://localhost:3000');
if (base.username || base.password || (base.protocol !== 'https:' &&
    !(base.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)))) {
  throw new Error('Use an HTTPS app URL or local HTTP for the reminder worker.');
}
const endpoint = new URL('/api/appointment-reminders/dispatch', base);
const once = process.argv.includes('--once');
const shutdown = new AbortController();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => shutdown.abort());

async function run() {
  const response = await fetch(endpoint, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token }, redirect: 'error',
    signal: AbortSignal.any([AbortSignal.timeout(55_000), shutdown.signal]),
  });
  if (!response.ok) throw new Error('Reminder dispatch returned HTTP ' + response.status);
  const { attempted } = await response.json();
  if (attempted || once) console.log('Appointment SMS attempts: ' + attempted);
}

do {
  try {
    await run();
  } catch (error) {
    if (!shutdown.signal.aborted) console.error(error.message);
    if (once) process.exitCode = 1;
  }
  if (!once && !shutdown.signal.aborted) await delay(30_000, undefined, { signal: shutdown.signal }).catch(() => {});
} while (!once && !shutdown.signal.aborted);
