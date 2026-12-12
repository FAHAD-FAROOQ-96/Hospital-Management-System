import { createHmac, timingSafeEqual } from 'node:crypto';
import type { AppointmentSms } from '@prisma/client';
import { localFacility } from '@/lib/facility-config';

const callbackPath = '/api/appointment-reminders/twilio';
const loopback = ['localhost', '127.0.0.1', '[::1]'];

export function smsProvider() {
  if (process.env.HMS_DEMO_MODE === '1') return null;
  const { HMS_TWILIO_ACCOUNT_SID: account, HMS_TWILIO_AUTH_TOKEN: token, HMS_TWILIO_FROM: from,
    HMS_TWILIO_CALLBACK_URL: callback, HMS_TWILIO_TEST_ORIGIN: testOrigin } = process.env;
  if (!account || !/^AC[\da-f]{32}$/i.test(account) || !token || !from || !/^\+[1-9]\d{7,14}$/.test(from) || !callback || !URL.canParse(callback)) return null;
  const url = new URL(callback);
  const simulator = testOrigin && URL.canParse(testOrigin) ? new URL(testOrigin) : null;
  if (testOrigin && (!simulator || simulator.protocol !== 'http:' || !loopback.includes(simulator.hostname) ||
      simulator.href !== simulator.origin + '/')) return null;
  if (url.username || url.password || url.search || url.hash || url.pathname !== callbackPath ||
      (url.protocol !== 'https:' && !(simulator && url.protocol === 'http:' && loopback.includes(url.hostname)))) return null;
  return { account, token, from, callback, api: simulator?.origin ?? 'https://api.twilio.com' };
}

type Provider = NonNullable<ReturnType<typeof smsProvider>>;
export type Delivery = { status: 'ACCEPTED' | 'SENT' | 'DELIVERED' | 'FAILED'; sid: string; code?: string };

export function safeEquals(received: string, expected: string) {
  const first = Buffer.from(received);
  const second = Buffer.from(expected);
  return first.length === second.length && timingSafeEqual(first, second);
}
const callbackFor = (provider: Provider, id: string) => provider.callback + '?message=' + encodeURIComponent(id);

export function verifiedCallback(provider: Provider, id: string, fields: URLSearchParams, signature: string) {
  const names = [...new Set(fields.keys())].sort();
  const signedText = names.reduce((text, name) =>
    text + [...new Set(fields.getAll(name))].sort().map(value => name + value).join(''), callbackFor(provider, id));
  return safeEquals(signature, createHmac('sha1', provider.token).update(signedText).digest('base64'));
}

const states: Record<string, Delivery['status']> = {
  accepted: 'ACCEPTED', scheduled: 'ACCEPTED', queued: 'ACCEPTED', sending: 'ACCEPTED',
  sent: 'SENT', delivered: 'DELIVERED', failed: 'FAILED', undelivered: 'FAILED', canceled: 'FAILED',
};
const errorCode = (value: unknown) => typeof value === 'number' || typeof value === 'string' ? /^\d{3,8}$/.exec(String(value))?.[0] : undefined;

export function delivery(sid: unknown, status: unknown, code: unknown): Delivery | null {
  if (typeof status !== 'string' || !Object.hasOwn(states, status) || typeof sid !== 'string' || !/^(SM|MM)[\da-f]{32}$/i.test(sid)) return null;
  return { sid, status: states[status], code: errorCode(code) };
}

function messageText(message: AppointmentSms) {
  const time = message.visitDate + ' at ' + message.visitTime + ' Pakistan time';
  const notice = message.kind === 'CANCELLED' ? 'Your appointment on ' + time + ' was cancelled.'
    : message.kind === 'RESCHEDULED' ? 'Your appointment was moved to ' + time + '.'
      : 'Appointment reminder for ' + time + '.';
  return localFacility().name + ': ' + notice + ' Contact reception to change SMS preferences.';
}

type DispatchResult = { kind: 'delivery'; data: Delivery } | { kind: 'retry' | 'failed' | 'unknown'; code: string };

export async function sendAppointmentSms(provider: Provider, message: AppointmentSms): Promise<DispatchResult> {
  const validity = Math.min(36_000, Math.max(1, Math.floor((message.expiresAt.getTime() - Date.now()) / 1000)));
  try {
    const response = await fetch(provider.api + '/2010-04-01/Accounts/' + provider.account + '/Messages.json', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
      headers: { Authorization: 'Basic ' + Buffer.from(provider.account + ':' + provider.token).toString('base64') },
      body: new URLSearchParams({ To: message.phone, From: provider.from, Body: messageText(message),
        StatusCallback: callbackFor(provider, message.id), ValidityPeriod: String(validity) }),
    });
    if (response.status === 429) return { kind: 'retry', code: 'RATE_LIMITED' };
    if (response.status >= 500) return { kind: 'unknown', code: 'PROVIDER_UNCONFIRMED' };
    const payload = await response.json().catch(() => null);
    if (!response.ok) return { kind: 'failed', code: errorCode(payload?.code) ?? 'PROVIDER_REJECTED' };
    const data = delivery(payload?.sid, payload?.status ?? 'queued', payload?.error_code);
    return data ? { kind: 'delivery', data } : { kind: 'unknown', code: 'PROVIDER_UNCONFIRMED' };
  } catch {
    return { kind: 'unknown', code: 'PROVIDER_UNCONFIRMED' };
  }
}
