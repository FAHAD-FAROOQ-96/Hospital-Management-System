import { z } from 'zod';
import { recordDelivery, temporaryWriteConflict } from '@/lib/appointment-sms-delivery';
import { delivery, smsProvider, verifiedCallback } from '@/lib/appointment-sms-provider';

export async function POST(request: Request) {
  const provider = smsProvider();
  if (!provider) return new Response(null, { status: 503 });
  const signature = request.headers.get('x-twilio-signature');
  if (!signature) return new Response(null, { status: 403 });
  const query = new URL(request.url).searchParams;
  const id = z.uuid().safeParse(query.get('message'));
  if (!id.success || [...query.keys()].length !== 1 ||
      request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') {
    return new Response(null, { status: 400 });
  }
  if (Number(request.headers.get('content-length')) > 8192) return new Response(null, { status: 413 });
  const body = await request.text();
  if (Buffer.byteLength(body) > 8192) return new Response(null, { status: 413 });
  const fields = new URLSearchParams(body);
  if (!verifiedCallback(provider, id.data, fields, signature) || fields.get('AccountSid') !== provider.account) {
    return new Response(null, { status: 403 });
  }
  if (['AccountSid', 'MessageSid', 'MessageStatus', 'ErrorCode'].some(name => fields.getAll(name).length > 1)) {
    return new Response(null, { status: 400 });
  }
  const data = delivery(fields.get('MessageSid'), fields.get('MessageStatus'), fields.get('ErrorCode'));
  try {
    if (data) await recordDelivery(id.data, data);
    return new Response(null, { status: 204 });
  } catch (error) {
    if (!temporaryWriteConflict(error)) throw error;
    return new Response(null, { status: 503 });
  }
}
