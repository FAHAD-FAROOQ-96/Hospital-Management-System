import { NextResponse } from 'next/server';
import { processAppointmentSms, temporaryWriteConflict } from '@/lib/appointment-sms-delivery';
import { safeEquals, smsProvider } from '@/lib/appointment-sms-provider';

export const maxDuration = 60;

export async function POST(request: Request) {
  const token = process.env.HMS_REMINDER_WORKER_TOKEN;
  if (!token || token.length < 32 || !safeEquals(request.headers.get('authorization') ?? '', 'Bearer ' + token)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const provider = smsProvider();
  if (!provider) return NextResponse.json({ error: 'SMS delivery is not configured.' }, { status: 503 });
  try {
    return NextResponse.json(await processAppointmentSms(provider));
  } catch (error) {
    if (!temporaryWriteConflict(error)) throw error;
    return NextResponse.json({ error: 'The delivery queue is busy.' }, { status: 503 });
  }
}
