import { NextResponse } from 'next/server';
import { randomBytes, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { authorizeRoleApi } from '@/lib/server-auth';
import { includesAdministrativeRole } from '@/lib/account-roles';
import prisma from '@/lib/dbConnect';
import { OutpatientError, outpatientErrorResponse } from '@/lib/outpatient-errors';
import { accountMailer, sendAccountMail } from '@/lib/account-mail';

const invite = z.object({
  email: z.email().transform(value => value.toLowerCase()),
  name: z.string().trim().min(1).max(120),
  role: z.enum(['DOCTOR', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'RADIOLOGY_TECHNICIAN', 'RADIOLOGIST', 'PHARMACIST', 'NURSE', 'PATIENT', 'ADMIN', 'SUPER_ADMIN']),
});
const privateResponse = { headers: { 'Cache-Control': 'private, no-store' } };

export async function POST(request: Request) {
  const { denied, user } = await authorizeRoleApi('SUPER_ADMIN', 'ADMIN');
  if (denied) return denied;
  const parsed = invite.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid recipient and role.' }, { status: 400 });
  const { email, name, role } = parsed.data;
  if (user.role === 'ADMIN' && includesAdministrativeRole(role)) {
    return NextResponse.json({ error: 'Only a super admin can invite an administrator.' }, { status: 403 });
  }
  const mail = accountMailer();
  if (!mail && process.env.HMS_DEMO_MODE !== '1') {
    return NextResponse.json({ error: 'Configure invitation email delivery first.' }, { status: 503 });
  }
  try {
    const token = await prisma.$transaction(async tx => {
      const now = new Date();
      const existing = await tx.user.findUnique({ where: { email } });
      if (existing && (existing.status !== 'INVITED' || existing.role !== role || existing.banned)) {
        throw new OutpatientError('This email already belongs to another account.');
      }
      const id = existing?.id ?? randomUUID();
      if (!existing) await tx.user.create({ data: { id, name, email, role, status: 'INVITED', emailVerified: false, createdAt: now, updatedAt: now } });
      const pending = await tx.invitation.findFirst({ where: { userId: id, usedAt: null, expiresAt: { gt: now } }, orderBy: { createdAt: 'desc' } });
      if (pending) return pending.token;
      const token = randomBytes(32).toString('hex');
      await tx.invitation.create({ data: { token, userId: id, expiresAt: new Date(now.getTime() + 86_400_000) } });
      return token;
    });
    const link = new URL('/invite/' + token, process.env.BETTER_AUTH_URL || new URL(request.url).origin).href;
    if (!mail) return NextResponse.json({ demoLink: link }, privateResponse);
    try {
      await sendAccountMail(email, 'Your HMS invitation', 'Accept your HMS invitation within 24 hours:\n' + link);
    } catch {
      return NextResponse.json({ error: 'Email delivery failed. Submit the same invitation again to retry.' }, { status: 502 });
    }
    return NextResponse.json({ sent: true }, privateResponse);
  } catch (error) {
    return outpatientErrorResponse(error);
  }
}
